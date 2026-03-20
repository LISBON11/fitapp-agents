import 'dotenv/config';
import { createLogger } from './utils/logger.js';
import { Scheduler } from './utils/scheduler.js';
import { Coordinator } from '../agents/coordinator.js';
import { MarketScout } from '../agents/market-scout.js';
import { Critic } from '../agents/critic.js';
import { ProductAnalyst } from '../agents/product-analyst.js';
import { UXAdvisor } from '../agents/ux-advisor.js';
import { Prioritizer } from '../agents/prioritizer.js';
import { TaskWriter } from '../agents/task-writer.js';

const logger = createLogger({ name: 'main' });

async function main(): Promise<void> {
  logger.info('Starting fitapp-agents system...');

  // 1. Validate environment variables
  const requiredEnvVars = [
    'OPENAI_API_KEY',
    'NOTION_API_KEY',
    'NOTION_DATABASE_ID',
    'TELEGRAM_BOT_TOKEN',
    'TELEGRAM_CHAT_ID',
    'LINEAR_API_KEY',
    'LINEAR_TEAM_ID',
  ];

  const missingEnvVars = requiredEnvVars.filter((key) => !process.env[key]);

  if (missingEnvVars.length > 0) {
    logger.error(`Missing required environment variables: ${missingEnvVars.join(', ')}`);
    process.exit(1);
  }

  // 2. Initialize agents
  const coordinator = new Coordinator();
  const marketScout = new MarketScout();
  const critic = new Critic();
  const productAnalyst = new ProductAnalyst();
  const uxAdvisor = new UXAdvisor();
  const prioritizer = new Prioritizer();
  const taskWriter = new TaskWriter();

  // 3. Initialize scheduler
  const scheduler = new Scheduler({
    agents: {
      coordinator,
      'market-scout': marketScout,
      critic,
      'product-analyst': productAnalyst,
      'ux-advisor': uxAdvisor,
      prioritizer,
      'task-writer': taskWriter,
    },
  });

  // 4. Start scheduler
  scheduler.start();

  logger.info('System started successfully');

  // 5. Handle graceful shutdown
  const shutdown = (): void => {
    logger.info('Received shutdown signal');
    scheduler.stop();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((error) => {
  logger.error({ error }, 'Fatal error in main loop');
  process.exit(1);
});
