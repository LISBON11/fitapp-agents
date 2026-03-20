import { Scheduler } from '../scheduler.js';
import { BaseAgent } from '../../../agents/base-agent.js';
import { AgentRole } from '../../types/index.js';
import * as cron from 'node-cron';
import { mock, MockProxy } from 'jest-mock-extended';

jest.mock('node-cron');

describe('Scheduler', () => {
  let scheduler: Scheduler;
  let agents: Record<AgentRole, MockProxy<BaseAgent>>;
  let mockTask: MockProxy<cron.ScheduledTask>;

  beforeEach(() => {
    agents = {
      coordinator: mock<BaseAgent>(),
      'market-scout': mock<BaseAgent>(),
      'product-analyst': mock<BaseAgent>(),
      'ux-advisor': mock<BaseAgent>(),
      prioritizer: mock<BaseAgent>(),
      critic: mock<BaseAgent>(),
      'task-writer': mock<BaseAgent>(),
    };

    mockTask = mock<cron.ScheduledTask>();
    (cron.schedule as jest.Mock).mockReturnValue(mockTask);

    scheduler = new Scheduler({ agents: agents as unknown as Record<AgentRole, BaseAgent> });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should schedule agents on start', () => {
    scheduler.start();

    expect(cron.schedule).toHaveBeenCalledTimes(3);
    expect(cron.schedule).toHaveBeenCalledWith('*/15 * * * *', expect.any(Function)); // Coordinator
    expect(cron.schedule).toHaveBeenCalledWith('0 9 * * *', expect.any(Function)); // Market Scout
    expect(cron.schedule).toHaveBeenCalledWith('*/10 * * * *', expect.any(Function)); // Critic
  });

  it('should stop all tasks on stop', () => {
    scheduler.start();
    scheduler.stop();

    expect(mockTask.stop).toHaveBeenCalledTimes(3);
  });

  it('should run agent manually', async () => {
    const role: AgentRole = 'market-scout';
    const task = 'Test task';
    agents[role].run.mockResolvedValue({ success: true, output: 'Done' });

    const result = await scheduler.runAgentNow({ agentRole: role, task });

    expect(agents[role].run).toHaveBeenCalledWith({ task });
    expect(result).toEqual({ success: true, output: 'Done' });
  });

  it('should handle missing agent in runAgentNow', async () => {
    // Create a scheduler with missing agent
    const partialAgents = { ...agents };
    delete (partialAgents as Partial<Record<AgentRole, BaseAgent>>)['market-scout'];
    const partialScheduler = new Scheduler({
      agents: partialAgents as unknown as Record<AgentRole, BaseAgent>,
    });

    const result = await partialScheduler.runAgentNow({ agentRole: 'market-scout', task: 'Test' });

    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('should handle error in runAgentNow', async () => {
    const role: AgentRole = 'market-scout';
    agents[role].run.mockRejectedValue(new Error('Run failed'));

    const result = await scheduler.runAgentNow({ agentRole: role, task: 'Test' });

    expect(result.success).toBe(false);
    expect(result.error).toBe('Run failed');
  });
});
