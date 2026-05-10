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
import { BrainstormService } from '../brainstorm/brainstorm.service';
import { sanitizeInput, isValidId } from '../common/utils/input-sanitizer';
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

// ── Brainstorm Payload Types ───────────────────────────────────

interface BrainstormJoinPayload {
  brainstormId: string;
}

interface BrainstormLeavePayload {
  brainstormId: string;
}

interface BrainstormReplyPayload {
  brainstormId: string;
  text: string;
}

interface BrainstormContinuePayload {
  brainstormId: string;
}

interface BrainstormRevisePayload {
  brainstormId: string;
  section: string;
  instruction: string;
}

interface BrainstormEndPayload {
  brainstormId: string;
}

interface BrainstormSynthesizePayload {
  brainstormId: string;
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
  private readonly socketBrainstormMap = new Map<string, string>();
  private readonly typingTimers = new Map<string, NodeJS.Timeout>();
  private readonly brainstormLocks = new Map<string, boolean>();
  private connectionTimestamps = new Map<string, number[]>();
  private readonly WS_RATE_LIMIT = 20;
  private readonly WS_RATE_WINDOW_MS = 1000;

  private checkConnectionRateLimit(clientId: string): boolean {
    const now = Date.now();
    const timestamps = this.connectionTimestamps.get(clientId) ?? [];
    const recent = timestamps.filter(t => now - t < this.WS_RATE_WINDOW_MS);
    recent.push(now);
    this.connectionTimestamps.set(clientId, recent);
    if (recent.length > this.WS_RATE_LIMIT) {
      return false;
    }
    return true;
  }

  constructor(
    private readonly debateService: DebateService,
    private readonly brainstormService: BrainstormService,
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
    const brainstormId = this.socketBrainstormMap.get(client.id);
    if (brainstormId) {
      client.leave(brainstormId);
      this.socketBrainstormMap.delete(client.id);
    }
    this.socketUserMap.delete(client.id);
    this.connectionTimestamps.delete(client.id);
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

    // Security: validate debate ID format
    if (!isValidId(payload.debateId)) {
      client.emit('debate:error', { message: 'Invalid debate ID' });
      return;
    }

    // Security: rate limit check
    if (!this.checkConnectionRateLimit(client.id)) {
      client.emit('debate:error', { message: 'Slow down! Too many messages.' });
      return;
    }

    // Security: sanitize user input
    const sanitized = sanitizeInput(payload.text, payload.debateId);
    if (sanitized.blocked) {
      client.emit('debate:error', { message: sanitized.reason ?? 'Message blocked' });
      return;
    }

    this.clearTypingTimer(client.id);

    try {
      const userId = this.socketUserMap.get(client.id) ?? 'anonymous';
      const { debateId } = payload;

      this.server.to(debateId).emit('debate:typing', { debateId, isTyping: false });

      await this.streamAgentResponse(debateId, userId, {
        type: 'counter',
        message: sanitized.sanitized,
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

    // Security: validate debate ID format
    if (!isValidId(payload.debateId)) {
      client.emit('debate:error', { message: 'Invalid debate ID' });
      return;
    }

    // Security: rate limit check
    if (!this.checkConnectionRateLimit(client.id)) {
      client.emit('debate:error', { message: 'Slow down! Too many messages.' });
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

  // ── Brainstorm WebSocket Handlers ──────────────────────────────

  @SubscribeMessage('brainstorm:join')
  async handleBrainstormJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: BrainstormJoinPayload,
  ) {
    if (!payload?.brainstormId) {
      client.emit('brainstorm:error', { message: 'brainstormId is required' });
      return;
    }

    try {
      await client.join(payload.brainstormId);
      this.socketBrainstormMap.set(client.id, payload.brainstormId);

      const state = await this.brainstormService.getBrainstorm(payload.brainstormId);
      client.emit('brainstorm:state', state);

      // Auto-generate opening message if phase is active and no turns yet
      const stateAny = state as any;
      const activePhases = ['opening', 'exploration', 'discussion'];
      if (
        activePhases.includes(stateAny.phase) &&
        (!stateAny.turns || stateAny.turns.length === 0)
      ) {
        await this.streamBrainstormAction(payload.brainstormId, { type: 'continue' });
      }
    } catch (err) {
      client.emit('brainstorm:error', {
        message: err instanceof Error ? err.message : 'Failed to join brainstorm',
      });
    }
  }

  @SubscribeMessage('brainstorm:leave')
  handleBrainstormLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: BrainstormLeavePayload,
  ) {
    if (!payload?.brainstormId) return;
    client.leave(payload.brainstormId);
    this.socketBrainstormMap.delete(client.id);
  }

  @SubscribeMessage('brainstorm:reply')
  async handleBrainstormReply(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: BrainstormReplyPayload,
  ) {
    if (!payload?.brainstormId || !payload?.text) {
      client.emit('brainstorm:error', { message: 'brainstormId and text are required' });
      return;
    }

    // Security: validate brainstorm ID format
    if (!isValidId(payload.brainstormId)) {
      client.emit('brainstorm:error', { message: 'Invalid brainstorm ID' });
      return;
    }

    // Security: rate limit check
    if (!this.checkConnectionRateLimit(client.id)) {
      client.emit('brainstorm:error', { message: 'Slow down! Too many messages.' });
      return;
    }

    // Security: sanitize user input
    const replySanitized = sanitizeInput(payload.text, payload.brainstormId);
    if (replySanitized.blocked) {
      client.emit('brainstorm:error', { message: replySanitized.reason ?? 'Message blocked' });
      return;
    }

    try {
      await this.streamBrainstormAction(payload.brainstormId, {
        type: 'reply',
        text: replySanitized.sanitized,
      });
    } catch (err) {
      client.emit('brainstorm:error', {
        message: err instanceof Error ? err.message : 'Failed to process reply',
      });
    }
  }

  @SubscribeMessage('brainstorm:continue')
  async handleBrainstormContinue(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: BrainstormContinuePayload,
  ) {
    if (!payload?.brainstormId) {
      client.emit('brainstorm:error', { message: 'brainstormId is required' });
      return;
    }

    try {
      await this.streamBrainstormAction(payload.brainstormId, {
        type: 'continue',
      });
    } catch (err) {
      client.emit('brainstorm:error', {
        message: err instanceof Error ? err.message : 'Failed to continue brainstorm',
      });
    }
  }

  @SubscribeMessage('brainstorm:revise')
  async handleBrainstormRevise(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: BrainstormRevisePayload,
  ) {
    if (!payload?.brainstormId || !payload?.section || !payload?.instruction) {
      client.emit('brainstorm:error', { message: 'brainstormId, section, and instruction are required' });
      return;
    }

    // Security: validate brainstorm ID format
    if (!isValidId(payload.brainstormId)) {
      client.emit('brainstorm:error', { message: 'Invalid brainstorm ID' });
      return;
    }

    // Security: rate limit check
    if (!this.checkConnectionRateLimit(client.id)) {
      client.emit('brainstorm:error', { message: 'Slow down! Too many messages.' });
      return;
    }

    // Security: sanitize revision instruction
    const reviseSanitized = sanitizeInput(payload.instruction);
    if (reviseSanitized.blocked) {
      client.emit('brainstorm:error', { message: reviseSanitized.reason ?? 'Revision instruction blocked' });
      return;
    }

    try {
      await this.streamBrainstormAction(payload.brainstormId, {
        type: 'revise',
        revision: {
          section: payload.section as any,
          instruction: reviseSanitized.sanitized,
        },
      });
    } catch (err) {
      client.emit('brainstorm:error', {
        message: err instanceof Error ? err.message : 'Failed to process revision',
      });
    }
  }

  @SubscribeMessage('brainstorm:party')
  async handleBrainstormParty(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: BrainstormContinuePayload,
  ) {
    if (!payload?.brainstormId) {
      client.emit('brainstorm:error', { message: 'brainstormId is required' });
      return;
    }

    try {
      client.emit('brainstorm:party:start', { brainstormId: payload.brainstormId });
      await this.streamBrainstormAction(payload.brainstormId, {
        type: 'party',
      });
    } catch (err) {
      client.emit('brainstorm:error', {
        message: err instanceof Error ? err.message : 'Failed to start party mode',
      });
    } finally {
      client.emit('brainstorm:party:end', { brainstormId: payload.brainstormId });
    }
  }

  @SubscribeMessage('brainstorm:end')
  async handleBrainstormEnd(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: BrainstormEndPayload,
  ) {
    if (!payload?.brainstormId) {
      client.emit('brainstorm:error', { message: 'brainstormId is required' });
      return;
    }

    try {
      await this.streamBrainstormAction(payload.brainstormId, {
        type: 'end',
      });

      client.leave(payload.brainstormId);
      this.socketBrainstormMap.delete(client.id);
    } catch (err) {
      client.emit('brainstorm:error', {
        message: err instanceof Error ? err.message : 'Failed to end brainstorm',
      });
    }
  }

  // ── Private: Stream Brainstorm Events ─────────────────────────

  private async streamBrainstormAction(
    brainstormId: string,
    body: { type: 'continue' | 'reply' | 'revise' | 'end' | 'party'; text?: string; revision?: any },
  ): Promise<void> {
    // Mutex: prevent concurrent streams for the same session
    if (this.brainstormLocks.get(brainstormId)) {
      return; // Another stream is already running for this session
    }
    this.brainstormLocks.set(brainstormId, true);

    try {
    const stream = this.brainstormService.processAction(brainstormId, body);
    let accumulated = '';

    for await (const event of stream) {
      const typed = event as unknown as Record<string, unknown>;

      if (typed.type === 'agent_speaking') {
        this.server.to(brainstormId).emit('brainstorm:agent:speaking', {
          brainstormId,
          agentName: typed.agentName,
          agentRole: typed.agentRole,
        });
      } else if (typed.type === 'agent_chunk') {
        accumulated += String(typed.chunk ?? '');
        this.server.to(brainstormId).emit('brainstorm:agent:chunk', {
          brainstormId,
          agentName: typed.agentName,
          chunk: typed.chunk,
        });
      } else if (typed.type === 'agent_done') {
        this.server.to(brainstormId).emit('brainstorm:agent:done', {
          brainstormId,
          agentName: typed.agentName,
          agentRole: typed.agentRole,
          message: accumulated,
        });
        accumulated = '';
      } else if (typed.type === 'phase_change') {
        this.server.to(brainstormId).emit('brainstorm:phase', {
          brainstormId,
          oldPhase: typed.oldPhase,
          newPhase: typed.newPhase,
        });
      } else if (typed.type === 'synthesis_done') {
        this.server.to(brainstormId).emit('brainstorm:synthesis', {
          brainstormId,
          output: typed.output,
        });
      } else if (typed.type === 'revision_done') {
        this.server.to(brainstormId).emit('brainstorm:revision', {
          brainstormId,
          revision: typed.revision,
        });
      } else if (typed.type === 'brainstorm_ended') {
        this.server.to(brainstormId).emit('brainstorm:ended', {
          brainstormId,
          output: (typed.data as Record<string, unknown>)?.output,
          revisions: (typed.data as Record<string, unknown>)?.revisions,
        });
      }
    }

    // Notify client that the entire batch/stream is complete
    this.server.to(brainstormId).emit('brainstorm:batch:done', { brainstormId });
    } finally {
      this.brainstormLocks.delete(brainstormId);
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
