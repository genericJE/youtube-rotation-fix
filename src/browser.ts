/** The slice of the WebExtension API used here. */
interface Tab {
  id?: number;
  url?: string;
  lastAccessed?: number;
}

interface Browser {
  runtime: { onMessage: { addListener(listener: (message: unknown) => void): void } };
  browserAction: { onClicked: { addListener(listener: (tab: Tab) => void): void } };
  tabs: {
    query(filter: { url: string[] }): Promise<Tab[]>;
    update(id: number, change: { active: boolean }): Promise<Tab>;
    sendMessage(id: number, message: unknown): Promise<unknown>;
  };
}

declare const globalThis: { browser: Browser };

export const browser = globalThis.browser;
export const FIX_MESSAGE = 'fix-rotation';
