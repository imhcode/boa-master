import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { DebateService } from '../debate/debate.service';

// ── Payload Types ───────────────────────────────────────────────────

interface JoinPayload {
  debateId: string;
}

interface LeavePayload {
  debateId: string;
}

interface MessagePayload {
  debateId: string;
  text: string;
  typingSpeed?: number;
}

interface ActionPayload {
  debateId: string;
  action: {
    type: 'counter' | 'defend' | 'calm' | 'walk_out';
    targetAgent?: string;
  };
}

interface TypingPayload {
  debateId: string;
}

// ── Gateway ────────────────────────────────────────────────────────

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN === '*' ? true : process.env.CORS_ORIGIN?.split(','),
    credentials: true,
  },
  namespace: '/debate',
})
export class WebsocketGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(WebsocketGateway.name);
  private readonly socketDebateMap = new Map<string, string>();
  private readonly typingTimers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly debateService: DebateService) {}

  // ── Lifecycle ────────────────────────────────────────────────────

  handleConnection(client: Socket): void {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    const debateId = this.socketDebateMap.get(client.id);
    if (debateId) {
      client.leave(debateId);
      this.socketDebateMap.delete(client.id);
      this.clearTypingTimer(client.id);
    }
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  // ── Client → Server: debate:join ────────────────────────────────

  @SubscribeMessage('debate:join')
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: JoinPayload,
  ) {
    if (!payload?.debateId) {
      client.emit('debate:error', { message: 'debateId is required' });
      return;
    }

    try {
      await client.join(payload.debateId);
      this.socketDebateMap.set(client.id, payload.debateId);

      const state = await this.debateService.getDebate(payload.debateId);
      client.emit('debate:state', state);
    } catch (err) {
      client.emit('debate:error', {
        message: err instanceof Error ? err.message : 'Failed to join debate',
      });
    }
  }

  // ── Client → Server: debate:leave ───────────────────────────────

  @SubscribeMessage('debate:leave')
  handleLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: LeavePayload,
  ) {
    if (!payload?.debateId) return;

    client.leave(payload.debateId);
    this.socketDebateMap.delete(client.id);
    this.clearTypingTimer(client.id);
  }

  // ── Client → Server: debate:message ─────────────────────────────

  @SubscribeMessage('debate:message')
  async handleMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: MessagePayload,
  ) {
    if (!payload?.debateId || !payload?.text) {
      client.emit('debate:error', { message: 'debateId and text are required' });
      return;
    }

    this.clearTypingTimer(client.id);

    try {
      const userId = this.getUserId(client);
      const { debateId } = payload;

      this.server.to(debateId).emit('debate:typing', { debateId, isTyping: false });

      const result: Record<string, any> = await this.debateService.processAction(debateId, userId, {
        type: 'counter',
        message: payload.text,
      });

      await this.emitAgentResponse(debateId, result);
      this.emitStateUpdates(debateId, result);
      this.emitSpecialEvents(debateId, result.events);

      if (result.ended) {
        this.server.to(debateId).emit('debate:end', result.result);
      }
    } catch (err) {
      client.emit('debate:error', {
        message: err instanceof Error ? err.message : 'Failed to process message',
      });
    }
  }

  // ── Client → Server: debate:action ──────────────────────────────

  @SubscribeMessage('debate:action')
  async handleAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: ActionPayload,
  ) {
    if (!payload?.debateId || !payload?.action?.type) {
      client.emit('debate:error', { message: 'debateId and action.type are required' });
      return;
    }

    const validActions = ['counter', 'defend', 'calm', 'walk_out'] as const;
    if (!validActions.includes(payload.action.type)) {
      client.emit('debate:error', { message: `Invalid action: ${payload.action.type}` });
      return;
    }

    try {
      const userId = this.getUserId(client);
      const { debateId } = payload;

      const result: Record<string, any> = await this.debateService.processAction(debateId, userId, {
        type: payload.action.type,
        targetAgent: payload.action.targetAgent,
      });

      await this.emitAgentResponse(debateId, result);
      this.emitStateUpdates(debateId, result);
      this.emitSpecialEvents(debateId, result.events);

      if (result.ended) {
        this.server.to(debateId).emit('debate:end', result.result);
      }
    } catch (err) {
      client.emit('debate:error', {
        message: err instanceof Error ? err.message : 'Failed to process action',
      });
    }
  }

  // ── Client → Server: debate:typing ──────────────────────────────

  @SubscribeMessage('debate:typing')
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: TypingPayload,
  ) {
    if (!payload?.debateId) return;

    const { debateId } = payload;

    this.server.to(debateId).emit('debate:typing', { debateId, isTyping: true });

    this.clearTypingTimer(client.id);
    this.typingTimers.set(client.id, setTimeout(() => {
      this.server.to(debateId).emit('debate:typing', { debateId, isTyping: false });
      this.typingTimers.delete(client.id);
    }, 3000));
  }

  // ── Private: Stream Agent Response (chunked) ────────────────────

  private async emitAgentResponse(
    debateId: string,
    result: Record<string, any>,
  ): Promise<void> {
    if (!result.agent || !result.message) return;

    const agentName = result.agent.name;

    // Signal that an agent is about to speak
    this.server.to(debateId).emit('debate:agent:speaking', {
      name: agentName,
      emotion: result.agent.mode,
    });

    // Simulate streaming by sending character chunks
    const message = result.message as string;
    const chunkSize = 6;

    for (let i = 0; i < message.length; i += chunkSize) {
      this.server.to(debateId).emit('debate:agent:message', {
        debateId,
        agentName,
        chunk: message.slice(i, i + chunkSize),
        index: i,
      });
      await this.sleep(25);
    }

    // Signal that the agent finished speaking
    this.server.to(debateId).emit('debate:agent:done', {
      debateId,
      agentName,
      message,
    });
  }

  // ── Private: Emit HR / Tension / Alignment Updates ──────────────

  private emitStateUpdates(
    debateId: string,
    result: Record<string, any>,
  ): void {
    // Heart rate
    if (result.user?.hr != null) {
      this.server.to(debateId).emit('debate:user:hr', {
        debateId,
        hr: result.user.hr,
        state: result.user.hrState,
      });
    }

    // Per-agent tension & alignment
    for (const agent of result.agents ?? []) {
      this.server.to(debateId).emit('debate:tension', {
        debateId,
        agentId: agent.id,
        agentName: agent.name,
        tension: agent.tension,
        mode: agent.mode,
      });

      this.server.to(debateId).emit('debate:alignment', {
        debateId,
        agentId: agent.id,
        agentName: agent.name,
        alignment: agent.alignment,
        mode: agent.mode,
      });
    }

    // Clash: agent tension >= 70 (heated threshold per CLAUDE.md)
    if (result.agent && result.agent.tension >= 70) {
      this.server.to(debateId).emit('debate:clash', {
        debateId,
        agentName: result.agent.name,
        agentId: result.agent.id,
        tension: result.agent.tension,
      });
    }
  }

  // ── Private: Emit Special Events ────────────────────────────────

  private emitSpecialEvents(
    debateId: string,
    events: Record<string, any>[] | undefined,
  ): void {
    if (!events) return;

    for (const event of events) {
      switch (event.type) {
        case 'auto_attack_telegraph':
          this.server.to(debateId).emit('debate:auto_attack:telegraph', event.data);
          break;
        case 'auto_attack':
          this.server.to(debateId).emit('debate:auto_attack:impact', event.data);
          break;
        case 'last_stand':
          this.server.to(debateId).emit('debate:last_stand:phase', event.data);
          break;
        case 'coalition':
          this.server.to(debateId).emit('debate:coalition', event.data);
          break;
      }
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────

  private getUserId(client: Socket): string {
    const auth = client.handshake.auth as Record<string, unknown> | undefined;
    const query = client.handshake.query;
    return (auth?.userId as string) ?? (query.userId as string) ?? 'anonymous';
  }

  private clearTypingTimer(socketId: string): void {
    const timer = this.typingTimers.get(socketId);
    if (timer) {
      clearTimeout(timer);
      this.typingTimers.delete(socketId);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
