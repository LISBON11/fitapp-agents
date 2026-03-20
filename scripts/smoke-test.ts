import 'dotenv/config';
import { NotionTool } from '../src/tools/notion';
import { LinearTool } from '../src/tools/linear';
import { TelegramTool } from '../src/tools/telegram';
import { MarketScout } from '../agents/market-scout';
import { createLogger } from '../src/utils/logger';

const logger = createLogger({ name: 'smoke-test' });

async function runSmokeTest(): Promise<void> {
  logger.info('Starting smoke test...');

  const results: Record<string, boolean> = {
    notion: false,
    linear: false,
    telegram: false,
    marketScout: false,
    publication: false,
  };

  // 1. Notion
  try {
    logger.info('Checking Notion connection...');
    const notionTool = new NotionTool();
    await notionTool.listPosts({ limit: 1 });
    results.notion = true;
    logger.info('✅ Notion connection successful');
  } catch (error) {
    logger.error({ err: error }, '❌ Notion connection failed');
  }

  // 2. Linear
  try {
    logger.info('Checking Linear connection...');
    const linearTool = new LinearTool();
    await linearTool.listIssues({ limit: 1 });
    results.linear = true;
    logger.info('✅ Linear connection successful');
  } catch (error) {
    logger.error({ err: error }, '❌ Linear connection failed');
  }

  // 3. Telegram
  try {
    logger.info('Checking Telegram connection...');
    const telegramTool = new TelegramTool();
    await telegramTool.sendNotification({
      notification: {
        type: 'info',
        title: 'Smoke Test',
        message: 'System smoke test started',
      },
    });
    results.telegram = true;
    logger.info('✅ Telegram connection successful');
  } catch (error) {
    logger.error({ err: error }, '❌ Telegram connection failed');
  }

  // 4. Market Scout
  try {
    logger.info('Running Market Scout...');
    const marketScout = new MarketScout();

    const task = 'Исследуй приложение Strong (id: 464254577 в App Store)';
    await marketScout.run({ task });
    results.marketScout = true;
    logger.info('✅ Market Scout run successful');

    // 5. Wait 30 seconds
    logger.info('Waiting 30 seconds for publication...');
    await new Promise((resolve) => setTimeout(resolve, 30000));

    // 6. Check publication
    logger.info('Checking publication in Notion...');
    const notionTool = new NotionTool();
    const posts = await notionTool.listPosts({ limit: 5 });
    const found = posts.some((p) => p.title.includes('Strong') || p.content.includes('Strong'));

    if (found) {
      results.publication = true;
      logger.info('✅ Publication found in Notion');
    } else {
      logger.error('❌ Publication NOT found in Notion');
    }
  } catch (error) {
    logger.error({ err: error }, '❌ Market Scout or Publication check failed');
  }

  // 7. Summary
  console.log('\n--- Smoke Test Results ---');
  console.log(`Notion: ${results.notion ? '✅' : '❌'}`);
  console.log(`Linear: ${results.linear ? '✅' : '❌'}`);
  console.log(`Telegram: ${results.telegram ? '✅' : '❌'}`);
  console.log(`Market Scout: ${results.marketScout ? '✅' : '❌'}`);
  console.log(`Publication: ${results.publication ? '✅' : '❌'}`);

  if (Object.values(results).every((r) => r)) {
    console.log('\n✅ ALL TESTS PASSED');
    process.exit(0);
  } else {
    console.log('\n❌ SOME TESTS FAILED');
    process.exit(1);
  }
}

runSmokeTest().catch((error) => {
  logger.error({ err: error }, 'Unhandled error in smoke test');
  process.exit(1);
});
