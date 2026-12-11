/**
 * Provider registry + selection (SPEC §6.8 PAY-001, ADR-003).
 *
 * Selection order:
 *  1. PAYMENT_PROVIDER env (explicit) — must be configured or we fail loudly.
 *  2. Fallback: sandbox when enabled (dev/staging).
 *
 * A real Tanzanian processor (mobile money / card aggregator) registers here
 * once ADR-003 approves it: implement PaymentProvider, add to PROVIDERS,
 * set env credentials. The financial core does not change.
 */
import type { PaymentProvider } from './payment-provider.js';
import { ProviderNotConfiguredError } from './payment-provider.js';
import { SandboxPaymentProvider } from './sandbox.provider.js';
import { GenericCheckoutProvider } from './generic-checkout.provider.js';

const sandbox = new SandboxPaymentProvider();

export const PROVIDERS: Readonly<Record<string, PaymentProvider>> = {
  sandbox: sandbox,
  generic_checkout: new GenericCheckoutProvider(),
};

export function sandboxProvider(): SandboxPaymentProvider {
  return sandbox;
}

/** Selected provider name from env (default: sandbox). */
export function selectedProviderName(): string {
  return (process.env['PAYMENT_PROVIDER'] ?? 'sandbox').toLowerCase();
}

/** Resolve the active provider or throw ProviderNotConfiguredError. */
export function getActiveProvider(): PaymentProvider {
  const name = selectedProviderName();
  const provider = PROVIDERS[name];
  if (!provider) {
    throw new ProviderNotConfiguredError(name, [`unknown PAYMENT_PROVIDER "${name}" (known: ${Object.keys(PROVIDERS).join(', ')})`]);
  }
  if (!provider.isConfigured()) {
    throw new ProviderNotConfiguredError(name, provider.missingConfig());
  }
  return provider;
}

/** Non-throwing status for health/ops surfaces. */
export function providerStatus(): Array<{ name: string; displayName: string; configured: boolean; missing: string[]; active: boolean }> {
  const active = selectedProviderName();
  return Object.values(PROVIDERS).map((p) => ({
    name: p.name,
    displayName: p.displayName,
    configured: p.isConfigured(),
    missing: p.missingConfig(),
    active: p.name === active,
  }));
}
