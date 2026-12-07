import type { Faction } from './types';

/** Pseudo-faction used wherever a territory has no owner yet. Never sent to or stored by the server. */
export const CONTESTED_ID = '__contested';

export const CONTESTED: Faction = {
  id: CONTESTED_ID,
  name: 'Contested',
  shortName: 'Contested',
  subtitle: 'Unclaimed. The winner of a battle here claims it.',
  color: '#9aa6c9',
  emblem: 'contested',
  emblemUrl: null,
  homePlanetId: null,
  stats: {
    battles: 0, victories: 0, defeats: 0, winPercentage: null, territoriesControlled: 0,
    territoriesConquered: 0, territoriesLost: 0, attacks: 0, attackVictories: 0, defences: 0, defenceVictories: 0,
  },
};
