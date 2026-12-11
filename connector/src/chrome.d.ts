/**
 * Connector'ın kullandığı tarayıcı eklentisi API'lerinin en küçük tür bildirimi (yalnız
 * kullanılanlar; @types/chrome bağımlılığı eklenmez). Chrome, Edge ve Firefox (MV3) aynı adla sunar.
 */
declare namespace chrome {
  namespace storage {
    const local: {
      get(key: string): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
      remove(key: string): Promise<void>;
    };
  }
  namespace permissions {
    interface Permissions { origins?: string[]; permissions?: string[] }
    function contains(p: Permissions): Promise<boolean>;
    function request(p: Permissions): Promise<boolean>;
  }
  namespace tabs {
    interface Tab { id?: number; url?: string }
    function query(q: { active: boolean; currentWindow: boolean }): Promise<Tab[]>;
  }
  namespace scripting {
    function executeScript<T>(o: { target: { tabId: number }; func: () => T }): Promise<{ result?: T }[]>;
  }
}
