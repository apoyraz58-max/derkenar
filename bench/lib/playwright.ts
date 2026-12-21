/**
 * The small part of Playwright the fake-Word bench uses. Playwright is installed globally in
 * the bench environment (not a package dependency), so its own types are not resolvable here.
 */
export interface PwRoute {
  fulfill(o: { contentType?: string; body?: string; status?: number }): Promise<void>;
  abort(): Promise<void>;
}
export interface PwPage {
  goto(url: string): Promise<unknown>;
  evaluate(script: string): Promise<unknown>;
  evaluate<R>(fn: () => R | Promise<R>): Promise<R>;
  evaluate<R, A>(fn: (arg: A) => R | Promise<R>, arg: A): Promise<R>;
  waitForFunction<A>(fn: (arg: A) => unknown, arg: A, o?: { timeout?: number; polling?: number }): Promise<unknown>;
  waitForSelector(sel: string, o?: { timeout?: number; state?: string }): Promise<unknown>;
  click(sel: string, o?: { timeout?: number }): Promise<void>;
  fill(sel: string, value: string, o?: { timeout?: number }): Promise<void>;
  press(sel: string, key: string, o?: { timeout?: number }): Promise<void>;
  selectOption(sel: string, value: string, o?: { timeout?: number }): Promise<unknown>;
  keyboard: { press(key: string): Promise<void> };
  on(event: "pageerror", fn: (e: Error) => void): void;
}
export interface PwCdp {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
}
export interface PwContext {
  route(url: string | RegExp, fn: (r: PwRoute) => unknown): Promise<void>;
  addInitScript(script: string): Promise<void>;
  newPage(): Promise<PwPage>;
  newCDPSession(page: PwPage): Promise<PwCdp>;
  close(): Promise<void>;
}
export interface PwBrowser {
  newContext(o?: { viewport?: { width: number; height: number } }): Promise<PwContext>;
  version(): string;
  close(): Promise<void>;
}
export interface Playwright {
  chromium: { launch(o?: { args?: string[] }): Promise<PwBrowser> };
}
