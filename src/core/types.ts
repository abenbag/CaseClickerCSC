export interface Skin {
  id: string; name: string; ru: string; weapon: string; category: string;
  rarity: string; color: string; min: number; max: number; paint: number;
  stattrak: boolean; souvenir: boolean; collections: string[]; images: Record<string,string>;
}
export interface Container { id: string; name: string; ru: string; image: string | null; contains: string[]; rare: string[]; hasRare: boolean; archived?: boolean }
export interface Key { id: string; name: string; ru: string; image: string | null; crates: string[] }
export interface Database { skins: Skin[]; containers: Container[]; keys: Key[]; collectionNames?: Record<string,string> }
export interface Item {
  id: string; skinId: string; float: number; pattern: number; stattrak: boolean;
  source: string; acquired: number; locked: boolean;
}
export interface Settings {
  language: 'en' | 'ru'; volume: number; muted: boolean; instant: boolean;
  animations: boolean; numbers: boolean; speed: number;
  nickname?: string; avatar?: 'profile' | 'target' | 'bolt' | 'inventory';
}
export interface State {
  version: 1; revision: number; cents: number; search: number; xp: number;
  cases: Record<string,number>; keys: Record<string,number>; items: Item[];
  upgrades: Record<string,number>; clicks: number; searches: number; opened: number;
  sold: number; earned: number; lastTime: number; settings: Settings;
  discoveries: string[]; claimed: string[];
  streak: number; lastClick: number; remainder: number;
  lastCase?: string; autoSearchRemainder?: number; clickRemainder?: number;
}
export type Action =
  | { type: 'click' | 'search' | 'tick' }
  | { type: 'buy'; kind: 'case' | 'key'; id: string; count: number }
  | { type: 'open'; id: string; count: number; autoKey: boolean }
  | { type: 'sell' | 'lock'; id: string }
  | { type: 'upgrade'; id: string; count: number }
  | { type: 'settings'; settings: Settings }
  | { type: 'claim'; id: string }
  | { type: 'trade'; ids: string[] };
export interface Result { state: State; message?: string; drops?: Item[]; amount?: number; found?: number; seconds?: number }
