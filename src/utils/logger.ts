import pino, { Logger } from 'pino';

/**
 * Создает экземпляр логгера с заданной конфигурацией.
 * В режиме разработки (NODE_ENV !== 'production') использует pino-pretty для форматирования.
 * В продакшене использует JSON формат.
 *
 * @param params - Параметры создания логгера
 * @param params.name - Имя логгера (обычно имя модуля или класса)
 * @returns Экземпляр логгера pino
 */
export function createLogger(params: { name: string }): Logger {
  const isDev = process.env.NODE_ENV !== 'production';
  const logLevel = process.env.LOG_LEVEL || 'info';

  return pino({
    name: params.name,
    level: logLevel,
    transport: isDev
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        }
      : undefined,
  });
}
