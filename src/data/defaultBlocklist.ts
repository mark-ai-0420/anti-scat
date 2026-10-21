export type RuleCategory = 'operators' | 'providers' | 'ads' | 'custom';
export interface Rule {
  id: string;
  label: string;
  category: RuleCategory;
  domains: string[];
  keywords?: string[];
}

// Curated seed list; mirrors change frequently. Remote updates supplement these roots.
export const DEFAULT_RULES: Rule[] = [
  { id: 'ph-major', label: 'PH operators', category: 'operators', domains: [
    'bingoplus.com', 'bingoplus.ph', 'bingoplus.com.ph', 'arenaplus.net', 'arenaplus.ph',
    'casinoplus.com.ph', 'casinoplus.ph', 'okbet.com', 'okbet.ph', '747.live', '747casino.ph',
    'playtime.ph', 'bet88.ph', 'bet88.com', 'panalobet.com', 'panalobet.ph', 'pesobet.com',
    'jiliko.com', 'jiliko.ph', 'mwplay888.com', 'taya365.com', 'phlwin.com', 'superace88.com',
    'phbet.com', 'phbet888.com', 'phbet888.vip', 'luckycola.com', 'luckycola.ph', 'winzir.ph',
    'melbet.com', '1xbet.com', 'stake.com', 'bk8.com', 'dafabet.com', '188bet.com',
    '22bet.com', 'w88.com', 'fun88.com', 'esabong.com', 'sabonginternational.com', 'sabongworld.com',
  ] },
  { id: 'jili', label: 'JILI / JDB', category: 'providers', domains: ['jiligames.com', 'jili-games.com', 'jiligaming.com', 'jdbgaming.com', 'jdb168.com'] },
  { id: 'pgsoft', label: 'PG Soft', category: 'providers', domains: ['pgsoft.com', 'pgsoft-games.com', 'pg-nmga.com', 'pgslot.com'] },
  { id: 'casino-providers', label: 'Casino game infrastructure', category: 'providers', domains: ['fachaigaming.com', 'fachai.com', 'pragmaticplay.com', 'pragmaticplay.net', 'ppgames.net', 'spribe.co', 'spribegaming.com', 'evolution.com', 'evolutiongaming.com', 'evoplay.games', 'cq9gaming.com', 'cqgame.games', 'habanerosystems.com', 'sexygaming.com'] },
  { id: 'popunder', label: 'Pop-under and ad networks', category: 'ads', domains: ['adsterra.com', 'adsterra.net', 'propellerads.com', 'propellerads.net', 'onclkds.com', 'popcash.net', 'popads.net', 'exoclick.com', 'exosrv.com', 'clickadu.com', 'hilltopads.com', 'hilltopads.net', 'trafficstars.com', 'richads.com', 'juicyads.com', 'voluum.com', 'voluumtrk.com', 'bemob.com', 'bemobtrcks.com'] },
  { id: 'gambling-promotions', label: 'Gambling redirect and bonus markers', category: 'ads', domains: [], keywords: ['scatter-bonus', 'free-100-gcash', 'jili-slot', 'pg-slot', 'agent_id='] },
];
export const DEFAULT_BLOCKLIST = DEFAULT_RULES;
export const BLOCKED_PACKAGES = ['com.bingoplus', 'com.arenaplus', 'com.okbet', 'com.playtime.ph'];
