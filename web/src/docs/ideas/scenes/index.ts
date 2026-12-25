// Registry of the 25 theme scene builders for the first 500 vault entries.

import { arcticScenes } from "./arctic";
import { bioluminescenceScenes } from "./bioluminescence";
import { brutalistScenes } from "./brutalist";
import { candyShopScenes } from "./candyShop";
import { chromeCityScenes } from "./chromeCity";
import { circuitBoardScenes } from "./circuitBoard";
import { dataGardenScenes } from "./dataGarden";
import { deepSpaceScenes } from "./deepSpace";
import { desertRadioScenes } from "./desertRadio";
import { dreamscapeScenes } from "./dreamscape";
import { dungeonScenes } from "./dungeon";
import { forestSignalScenes } from "./forestSignal";
import { hauntedLabScenes } from "./hauntedLab";
import { iceCavernScenes } from "./iceCavern";
import { jungleRuinsScenes } from "./jungleRuins";
import { junkMarketScenes } from "./junkMarket";
import { nanotechScenes } from "./nanotech";
import { orbitalFactoryScenes } from "./orbitalFactory";
import { retroArcadeScenes } from "./retroArcade";
import { ritualScenes } from "./ritual";
import { solarPunkScenes } from "./solarPunk";
import { toyboxScenes } from "./toybox";
import { underwaterScenes } from "./underwater";
import { vaporwaveScenes } from "./vaporwave";
import { weatherStationScenes } from "./weatherStation";

export type SceneBuilder = (theme: any, themeIndex: number) => any[];
export { type Scene } from "./kit";

// Order matches THEMES in ../themes.ts.
export const SCENE_BUILDERS: SceneBuilder[] = [
  deepSpaceScenes,
  hauntedLabScenes,
  candyShopScenes,
  brutalistScenes,
  bioluminescenceScenes,
  retroArcadeScenes,
  weatherStationScenes,
  dungeonScenes,
  solarPunkScenes,
  vaporwaveScenes,
  nanotechScenes,
  jungleRuinsScenes,
  arcticScenes,
  desertRadioScenes,
  underwaterScenes,
  circuitBoardScenes,
  ritualScenes,
  orbitalFactoryScenes,
  dreamscapeScenes,
  junkMarketScenes,
  iceCavernScenes,
  forestSignalScenes,
  chromeCityScenes,
  toyboxScenes,
  dataGardenScenes,
];
