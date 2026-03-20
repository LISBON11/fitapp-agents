import { AgentRunner } from '../agent-runner';
import { BaseAgent } from '../../../agents/base-agent';
import { LLMClient } from '../llm-client';
import { createLogger } from '../logger';

jest.mock('../llm-client');
jest.mock('../logger');

const mockedLLMClient = LLMClient as jest.MockedClass<typeof LLMClient>;
const mockedCreateLogger = createLogger as jest.Mock;

describe('AgentRunner', () => {
  let runner: AgentRunner;
  const mockLogger = {
    info: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
  };

  const mockLLMClientInstance = {
    chat: jest.fn(),
  };

  const mockAgent = {
    configuration: {
      role: 'coordinator',
      systemPrompt: 'System Prompt',
      tools: [],
    },
  } as unknown as BaseAgent;

  beforeEach(() => {
    mockedCreateLogger.mockReturnValue(mockLogger);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockedLLMClient.mockImplementation(() => mockLLMClientInstance as any);
    runner = new AgentRunner();
    jest.clearAllMocks();
  });

  it('should run agent successfully', async () => {
    mockLLMClientInstance.chat.mockResolvedValue('Success Output');

    const result = await runner.run({
      agent: mockAgent,
      task: 'Test Task',
      toolExecutors: {},
    });

    expect(mockLLMClientInstance.chat).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: [
          { role: 'system', content: 'System Prompt' },
          { role: 'user', content: 'Test Task' },
        ],
        tools: [],
      }),
    );

    expect(result).toEqual({
      success: true,
      output: 'Success Output',
    });
  });

  it('should handle context', async () => {
    mockLLMClientInstance.chat.mockResolvedValue('Output');

    await runner.run({
      agent: mockAgent,
      task: 'Task',
      context: 'Context',
      toolExecutors: {},
    });

    expect(mockLLMClientInstance.chat).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: [
          { role: 'system', content: 'System Prompt' },
          { role: 'user', content: 'Context\n\nTask: Task' },
        ],
      }),
    );
  });

  it('should handle errors', async () => {
    mockLLMClientInstance.chat.mockRejectedValue(new Error('LLM Error'));

    const result = await runner.run({
      agent: mockAgent,
      task: 'Task',
      toolExecutors: {},
    });

    expect(result).toEqual({
      success: false,
      output: '',
      error: 'Error: LLM Error',
    });
    expect(mockLogger.error).toHaveBeenCalled();
  });

  it('should execute tools correctly', async () => {
    const mockExecutor = jest.fn().mockResolvedValue({ result: 'ok' });

    // We need to capture the toolExecutor passed to chat and call it
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let capturedToolExecutor: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockLLMClientInstance.chat.mockImplementation(async (params: any) => {
      capturedToolExecutor = params.toolExecutor;
      return 'Output';
    });

    await runner.run({
      agent: mockAgent,
      task: 'Task',
      toolExecutors: {
        test_tool: mockExecutor,
      },
    });

    expect(capturedToolExecutor).toBeDefined();

    // Simulate tool call
    const toolResult = await capturedToolExecutor({
      id: 'call_1',
      name: 'test_tool',
      arguments: { arg: 'value' },
    });

    expect(mockExecutor).toHaveBeenCalledWith({ arg: 'value' });
    expect(toolResult).toBe(JSON.stringify({ result: 'ok' }));
  });

  it('should throw error if tool executor not found', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let capturedToolExecutor: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockLLMClientInstance.chat.mockImplementation(async (params: any) => {
      capturedToolExecutor = params.toolExecutor;
      return 'Output';
    });

    await runner.run({
      agent: mockAgent,
      task: 'Task',
      toolExecutors: {},
    });

    await expect(
      capturedToolExecutor({
        id: 'call_1',
        name: 'unknown_tool',
        arguments: {},
      }),
    ).rejects.toThrow('Tool executor not found for: unknown_tool');
  });
});
