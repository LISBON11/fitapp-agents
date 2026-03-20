import { BaseAgent } from './base-agent.js';
import { AgentRunResult, AgentRole, AgentState } from '../src/types/agents.js';
import { TelegramTool } from '../src/tools/telegram.js';
import { AgentRunner } from '../src/utils/agent-runner.js';

interface CoordinatorState extends AgentState {
  pendingTasks: Array<{
    agent: AgentRole;
    task: string;
    priority: 'high' | 'medium' | 'low';
    createdAt: string;
  }>;
}

export class Coordinator extends BaseAgent {
  private readonly telegramTool: TelegramTool;

  constructor() {
    super({
      config: {
        role: 'coordinator',
        systemPrompt: `Ты — Координатор, мозговой центр системы агентов для разработки фитнес-приложения.

Твои задачи:
1. Анализировать текущее состояние доски (какие публикации есть, какие статусы)
2. Определять, что нужно сделать дальше
3. Генерировать конкретные задачи для агентов
4. Следить за прогрессом

Правила:
- Генерируй 3-5 задач за раз, не больше
- Задачи должны быть конкретными и actionable
- Учитывай зависимости: Аналитик работает после Разведчика, Приоритизатор — после Аналитика
- Если публикация ждёт ревью больше 2 часов — напомни Критику

Формат задачи:
АГЕНТ: [роль]
ЗАДАЧА: [конкретное описание]
ПРИОРИТЕТ: [высокий/средний/низкий]`,
        tools: [],
      },
    });

    this.telegramTool = new TelegramTool();
  }

  async run(_params: { task: string; context?: string }): Promise<AgentRunResult> {
    this.logger.info('Starting Coordinator run');

    // 1. Load state
    const state = (await this.loadState()) as CoordinatorState;
    if (!state.pendingTasks) {
      state.pendingTasks = [];
    }

    // 2. Get all posts
    const posts = await this.notionTool.listPosts({ limit: 50 });
    const postsSummary = posts
      .map((p) => `- [${p.type}] ${p.title} (${p.status}) by ${p.author}`)
      .join('\n');

    this.logger.info({ postCount: posts.length }, 'Analyzed board state');

    // 3. Run LLM to generate tasks
    const runner = new AgentRunner();
    const result = await runner.run({
      agent: this,
      task: `Analyze the board state and generate tasks.\n\nBoard State:\n${postsSummary}`,
      toolExecutors: {},
    });

    if (!result.success || !result.output) {
      return result;
    }

    // 4. Parse tasks
    const newTasks = this.parseTasks(result.output);
    this.logger.info({ count: newTasks.length }, 'Generated new tasks');

    // 5. Update state
    const newState: CoordinatorState = {
      ...state,
      pendingTasks: [...state.pendingTasks, ...newTasks],
      lastRunAt: new Date(),
    };
    await this.saveState({ state: newState });

    // 6. Notify developer if needed
    const approvedPosts = posts.filter((p) => p.status === 'approved');
    if (approvedPosts.length > 0) {
      // Check if we haven't notified about these yet?
      // For simplicity, we just log or notify about new tasks.
      // The roadmap says "Notify developer if their decision is needed (posts with 'approved' status)"
      // But 'approved' usually means approved by Critic.
      // Maybe it means "final approval needed"?
      // The pipeline says "Wait for Critic approval + final human approval".
      // So maybe Coordinator should flag this.
    }

    return {
      success: true,
      output: `Generated ${newTasks.length} tasks.`,
    };
  }

  private parseTasks(output: string): Array<{
    agent: AgentRole;
    task: string;
    priority: 'high' | 'medium' | 'low';
    createdAt: string;
  }> {
    const tasks: Array<{
      agent: AgentRole;
      task: string;
      priority: 'high' | 'medium' | 'low';
      createdAt: string;
    }> = [];
    const lines = output.split('\n');

    let currentAgent: AgentRole | null = null;
    let currentTask: string | null = null;
    let currentPriority: 'high' | 'medium' | 'low' = 'medium';

    for (const line of lines) {
      if (line.startsWith('АГЕНТ:')) {
        if (currentAgent && currentTask) {
          tasks.push({
            agent: currentAgent,
            task: currentTask,
            priority: currentPriority,
            createdAt: new Date().toISOString(),
          });
        }
        const role = line.replace('АГЕНТ:', '').trim().toLowerCase();
        // Validate role
        if (
          [
            'coordinator',
            'market-scout',
            'product-analyst',
            'ux-advisor',
            'prioritizer',
            'critic',
            'task-writer',
          ].includes(role)
        ) {
          currentAgent = role as AgentRole;
        } else {
          currentAgent = null;
        }
        currentTask = null;
        currentPriority = 'medium';
      } else if (line.startsWith('ЗАДАЧА:')) {
        currentTask = line.replace('ЗАДАЧА:', '').trim();
      } else if (line.startsWith('ПРИОРИТЕТ:')) {
        const priority = line.replace('ПРИОРИТЕТ:', '').trim().toLowerCase();
        if (priority === 'высокий' || priority === 'high') currentPriority = 'high';
        else if (priority === 'низкий' || priority === 'low') currentPriority = 'low';
        else currentPriority = 'medium';
      }
    }

    if (currentAgent && currentTask) {
      tasks.push({
        agent: currentAgent,
        task: currentTask,
        priority: currentPriority,
        createdAt: new Date().toISOString(),
      });
    }

    return tasks;
  }
}
