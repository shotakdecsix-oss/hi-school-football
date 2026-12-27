import assert from 'node:assert/strict';
import { previewZones, phasePoints } from '../../ui/libraryPhasePreview.js';
import { ZONES } from '../../data/zones.js';
import { formationShape, shapeZones } from '../../data/shape.js';
import { roleZones } from '../../engine/zones.js';
import { region, ZONE_ROWS, ZONE_COLUMNS } from '../zoneLayout.js';
import { previewLibraryTactic } from '../tacticsLibrary.js';
import { NATIONAL_HISTORICAL_TACTICS } from '../../data/nationalHistoricalTactics.js';
import { CLASSIC_TEAM_TACTICS } from '../../data/classicTeams.js';
const std={formation:'4-4-2',tactics:{line:0}};
assert.deepEqual(previewZones(std), ZONES['4-4-2']);
const roles={5:'WG'}; assert.deepEqual(previewZones({...std,roles}),roleZones('4-4-2',null,roles));
const shape=formationShape('4-4-2'); shape[9][0]+=.02;
assert.deepEqual(previewZones({...std,shape,roles:undefined}),shapeZones(shape));
const custom=structuredClone(ZONES['4-4-2']);custom.att[0][0]='0a';assert.equal(previewZones({...std,shape,zones:custom}),custom);
for(const [i,[side,phase]] of [['att',0],['att',1],['att',2],['def',0],['def',1],['def',2]].entries()) {
  const positions=phasePoints(custom,i); assert.equal(positions.length,10);
  for(let slot=0;slot<10;slot++){const g=region(custom[side][phase][slot]);assert.deepEqual(positions[slot],[-52.5+(g.r+.5)*105/ZONE_ROWS,-34+(g.l+.5)*68/ZONE_COLUMNS]);}
}
for(const entry of [...NATIONAL_HISTORICAL_TACTICS,...CLASSIC_TEAM_TACTICS.map(x=>({...x,mode:'school'}))]) {
  const chosen=previewLibraryTactic(entry,entry.mode,std).setup; const copy=structuredClone(chosen);
  const z=previewZones(chosen); for(let i=0;i<6;i++) assert.equal(phasePoints(z,i).length,10);
  assert.deepEqual(chosen,copy,'表示は適用結果を変えない');
}
console.log('OK 戦術確認の6局面: 編集済み・役割・自由配置・標準、適用結果不変');
