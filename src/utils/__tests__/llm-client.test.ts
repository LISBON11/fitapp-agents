import { mock, MockProxy } from 'jest-mock-extended';
import OpenAI from 'openai';
import { LLMClient } from '../llm-client.js';

jest.mock('openai');

describe('LLMClient', () => {
  let client: LLMClient;
  let mockOpenAI: MockProxy<OpenAI>;
  let mockCompletions: MockProxy<OpenAI.Chat.Completions>;

  beforeEach(() => {
    mockOpenAI = mock<OpenAI>();
    mockCompletions = mock<OpenAI.Chat.Completions>();

    // Setup mock chain
    // @ts-expect-error - mock chain
    mockOpenAI.chat = { completions: mockCompletions };
    (OpenAI as unknown as jest.Mock).mockReturnValue(mockOpenAI);

    client = new LLMClient();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should return content from LLM', async () => {
    const mockResponse = {
      choices: [
        {
          message: {
            content: 'Hello world',
            tool_calls: [],
          },
        },
      ],
    };

    mockCompletions.create.mockResolvedValue(mockResponse as unknown as OpenAI.Chat.ChatCompletion);

    const result = await client.chat({ messages: [] });

    expect(result).toBe('Hello world');
    expect(mockCompletions.create).toHaveBeenCalledTimes(1);
  });

  it('should retry on failure', async () => {
    const error = new Error('API Error');
    const mockResponse = {
      choices: [
        {
          message: {
            content: 'Success after retry',
            tool_calls: [],
          },
        },
      ],
    };

    mockCompletions.create
      .mockRejectedValueOnce(error)
      .mockRejectedValueOnce(error)
      .mockResolvedValue(mockResponse as unknown as OpenAI.Chat.ChatCompletion);

    const result = await client.chat({ messages: [] });

    expect(result).toBe('Success after retry');
    expect(mockCompletions.create).toHaveBeenCalledTimes(3);
  });

  it('should fail after max retries', async () => {
    const error = new Error('Persistent API Error');

    mockCompletions.create.mockRejectedValue(error);

    await expect(client.chat({ messages: [] })).rejects.toThrow('Persistent API Error');
    // 1 initial + 3 retries = 4 calls? No, logic says loop 0 to maxRetries (3).
    // So 0, 1, 2, 3 = 4 calls.
    // Let's check implementation: for (let attempt = 0; attempt <= maxRetries; attempt++)
    // maxRetries = 3. So 0, 1, 2, 3. Yes, 4 calls.
    expect(mockCompletions.create).toHaveBeenCalledTimes(4);
  }, 10000);

  it('should execute tools and loop', async () => {
    const toolCall = {
      id: 'call_1',
      type: 'function',
      function: {
        name: 'test_tool',
        arguments: '{"arg":"val"}',
      },
    };

    const firstResponse = {
      choices: [
        {
          message: {
            content: null,
            tool_calls: [toolCall],
          },
        },
      ],
    };

    const secondResponse = {
      choices: [
        {
          message: {
            content: 'Final answer',
            tool_calls: [],
          },
        },
      ],
    };

    mockCompletions.create
      .mockResolvedValueOnce(firstResponse as unknown as OpenAI.Chat.ChatCompletion)
      .mockResolvedValueOnce(secondResponse as unknown as OpenAI.Chat.ChatCompletion);

    const toolExecutor = jest.fn().mockResolvedValue('tool result');

    const result = await client.chat({
      messages: [],
      toolExecutor,
    });

    expect(result).toBe('Final answer');
    expect(toolExecutor).toHaveBeenCalledWith({
      id: 'call_1',
      name: 'test_tool',
      arguments: { arg: 'val' },
    });
    expect(mockCompletions.create).toHaveBeenCalledTimes(2);
  });
});
