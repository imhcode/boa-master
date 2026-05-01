import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { DebateService, ActionBody } from '../debate/debate.service';
import type { RoomAwarenessEvent } from '../engine/room-awareness.types';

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

interface EndDebatePayload {
  debateId: string;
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
  namespace: '/ws',
})
export class WebsocketGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(WebsocketGateway.name);
  private readonly socketDebateMap = new Map<string, string>();
  private readonly socketUserMap = new Map<string, string>();
  private readonly typingTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly debateService: DebateService,
    private readonly jwtService: JwtService,
  ) {}

  // ── Lifecycle ────────────────────────────────────────────────────

  async handleConnection(client: Socket): Promise<void> {
    const userId = await this.getUserId(client);
    this.socketUserMap.set(client.id, userId);
    this.logger.log(`Client connected: ${client.id} (userId: ${userId})`);
  }

  handleDisconnect(client: Socket): void {
    const debateId = this.socketDebateMap.get(client.id);
    if (debateId) {
      client.leave(debateId);
      this.socketDebateMap.delete(client.id);
      this.clearTypingTimer(client.id);
    }
    this.socketUserMap.delete(client.id);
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
      const userId = this.socketUserMap.get(client.id) ?? 'anonymous';
      const { debateId } = payload;

      this.server.to(debateId).emit('debate:typing', { debateId, isTyping: false });

      await this.streamAgentResponse(debateId, userId, {
        type: 'counter',
        message: payload.text,
      }, client);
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
      const userId = this.socketUserMap.get(client.id) ?? 'anonymous';
      const { debateId } = payload;

      await this.streamAgentResponse(debateId, userId, {
        type: payload.action.type,
        targetAgent: payload.action.targetAgent,
      }, client);
    } catch (err) {
      client.emit('debate:error', {
        message: err instanceof Error ? err.message : 'Failed to process action',
      });
    }
  }

  // ── Client → Server: debate:typing ──────────────────────────────

  @SubscribeMessage('debate:end')
  async handleEndDebate(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: EndDebatePayload,
  ) {
    if (!payload?.debateId) {
      client.emit('debate:error', { message: 'debateId is required' });
      return;
    }

    try {
      const userId = this.socketUserMap.get(client.id) ?? 'anonymous';
      const debate = await this.debateService.endDebate(payload.debateId, userId);

      // Notify all clients in the room
      this.server.to(payload.debateId).emit('debate:ended', {
        debateId: payload.debateId,
        result: debate,
      });

      // Clean up socket state
      client.leave(payload.debateId);
      this.socketDebateMap.delete(client.id);
      this.clearTypingTimer(client.id);

      this.logger.log(`Debate ended manually: ${payload.debateId}`);
    } catch (err) {
      client.emit('debate:error', {
        message: err instanceof Error ? err.message : 'Failed to end debate',
      });
    }
  }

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

  // ── Private: Stream Agent Response (true LLM streaming) ─────────

  private async streamAgentResponse(
    debateId: string,
    userId: string,
    dto: ActionBody,
    client: Socket,
  ): Promise<void> {
    const stream = this.debateService.processActionStream(debateId, userId, dto);
    let accumulated = '';
    let agentName = '';

    for await (const chunk of stream) {
      if (chunk.type === 'meta') {
        // Agent is about to speak
        agentName = chunk.agent?.name ?? 'Agent';
        this.server.to(debateId).emit('debate:agent:speaking', {
          name: agentName,
          emotion: chunk.agent?.mode ?? 'neutral',
        });
      } else if (chunk.type === 'text') {
        // Real LLM chunk — emit immediately
        accumulated += chunk.chunk;
        this.server.to(debateId).emit('debate:agent:message', {
          debateId,
          agentName,
          chunk: chunk.chunk,
          index: accumulated.length - chunk.chunk.length,
        });
      } else if (chunk.type === 'agent_done') {
        // Intermediate agent completion (concurrent agents)
        const doneAgentName = chunk.agentName;
        this.server.to(debateId).emit('debate:agent:done', {
          debateId,
          agentName: doneAgentName,
          message: chunk.message,
          agent: chunk.agent,
        });
        // Reset accumulated for next agent
        accumulated = '';
        agentName = doneAgentName;
      } else if (chunk.type === 'reaction_chain_start') {
        // Agent reaction chain starting (inter-agent chat without user turn)
        this.server.to(debateId).emit('debate:reaction_chain:start', {
          debateId,
          depth: chunk.depth,
          mentions: chunk.mentions,
        });
      } else if (chunk.type === 'reaction_chain_end') {
        // Agent reaction chain ended
        this.server.to(debateId).emit('debate:reaction_chain:end', {
          debateId,
          depth: chunk.depth,
          totalExchanges: chunk.totalExchanges,
        });
      } else if (chunk.type === 'done') {
        const result = chunk.result;
        // Emit state updates
        this.emitStateUpdates(debateId, result);
        this.emitSpecialEvents(debateId, result.events);

        // Emit room awareness events
        this.emitRoomAwarenessEvents(debateId, result.roomAwarenessEvents);

        if (result.ended) {
          this.server.to(debateId).emit('debate:end', result.result);
        }
      }
    }
  }

  // ── Private: Stream Agent Response (chunked, legacy fallback) ───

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

  // ── Private: Emit Room Awareness Events ──────────────────────────

  private emitRoomAwarenessEvents(
    debateId: string,
    events: RoomAwarenessEvent[] | undefined,
  ): void {
    if (!events) return;

    for (const event of events) {
      switch (event.type) {
        case 'agent_thinking':
          this.server.to(debateId).emit('room:agent_thinking', event.data);
          break;
        case 'agent_mention':
          this.server.to(debateId).emit('room:agent_mention', event.data);
          break;
        case 'clash_agents':
          this.server.to(debateId).emit('room:clash_agents', event.data);
          break;
        case 'room_update':
          this.server.to(debateId).emit('room:update', event.data);
          break;
        case 'coalition_signal':
          this.server.to(debateId).emit('room:coalition_signal', event.data);
          break;
        case 'ally_forming':
          this.server.to(debateId).emit('room:ally_forming', event.data);
          break;
      }
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────

  private async getUserId(client: Socket): Promise<string> {
    // Priority 1: userId from query param (guest flow — passed from startDebate response)
    const query = client.handshake.query;
    if (query.userId && typeof query.userId === 'string' && query.userId !== 'anonymous') {
      return query.userId;
    }

    // Priority 1.5: userId from auth (for clients that can't set query params)
    const auth = client.handshake.auth as Record<string, unknown> | undefined;
    if (auth?.userId && typeof auth.userId === 'string' && auth.userId !== 'anonymous') {
      return auth.userId;
    }

    // Priority 2: JWT token from auth handshake
    const token = auth?.token as string | undefined;

    if (token) {
      try {
        const payload = await this.jwtService.verifyAsync<{ sub: string }>(token);
        return payload.sub;
      } catch {
        this.logger.warn('Invalid JWT token in WebSocket handshake');
      }
    }

    // Fallback: anonymous (may cause ownership check to fail)
    return 'anonymous';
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
