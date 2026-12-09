import { ServiceUnavailableException } from '@nestjs/common';

export function simulationEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'test' && env.PAYMENT_MODE === 'test-simulation';
}
export function requirePaymentSimulation(env: NodeJS.ProcessEnv = process.env): void {
  if (!simulationEnabled(env)) throw new ServiceUnavailableException('Bu işlem canlı ödemeye kapalı. Para çekilmedi veya transfer edilmedi.');
}
