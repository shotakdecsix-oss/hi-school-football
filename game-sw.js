// オフライン資産を変更したら node sim/test/refreshPwa.js を実行する。
// BEGIN ASSETS
const VERSION='f1508fee8de62fe1';
const ASSETS=[
  "data/combos.js",
  "data/cues.js",
  "data/destinations.js",
  "data/equipment-upgrades.js",
  "data/equipment.js",
  "data/faceparts.js",
  "data/formations.js",
  "data/kits.js",
  "data/lateGame.js",
  "data/person-name-materials.json",
  "data/real-schools.js",
  "data/roles.js",
  "data/rules.js",
  "data/selfcheck.js",
  "data/styles.js",
  "data/tactics.js",
  "data/traits.js",
  "data/zones.js",
  "engine/abil.js",
  "engine/ball.js",
  "engine/brain.js",
  "engine/consts.js",
  "engine/core/digest.js",
  "engine/core/math.js",
  "engine/core/rng.js",
  "engine/cue.js",
  "engine/decide.js",
  "engine/extreme.js",
  "engine/extremeScout.js",
  "engine/geom.js",
  "engine/match.js",
  "engine/percept.js",
  "engine/pk.js",
  "engine/sample.js",
  "engine/selfcheck.js",
  "engine/stamina.js",
  "engine/stats.js",
  "engine/tactic.js",
  "engine/touchlog.js",
  "engine/zones.js",
  "game.html",
  "game.webmanifest",
  "render/attackdir.js",
  "render/bubbles.js",
  "render/downPose.js",
  "render/footwork.js",
  "render/gkdive.js",
  "render/looks.js",
  "render/motion.js",
  "render/nametags.js",
  "render/sky.js",
  "render/sweat.js",
  "render/theme3d.js",
  "render/vendor/three.min.js",
  "render/venue.js",
  "render/view2d.js",
  "render/view3d.js",
  "render/zoneedit.js",
  "sim/advance.js",
  "sim/birthdays.js",
  "sim/careers.js",
  "sim/check.js",
  "sim/clock.js",
  "sim/clubActivities.js",
  "sim/coach.js",
  "sim/cohesion.js",
  "sim/competitions.js",
  "sim/condition.js",
  "sim/conversion.js",
  "sim/demo.js",
  "sim/equipment.js",
  "sim/fatigueSuggest.js",
  "sim/finance.js",
  "sim/fitnessPlanning.js",
  "sim/friendly.js",
  "sim/generation.js",
  "sim/growthHistory.js",
  "sim/growthTracking.js",
  "sim/injuries.js",
  "sim/leagueTiers.js",
  "sim/matchClock.js",
  "sim/matchEvents.js",
  "sim/matchPlans.js",
  "sim/matchPlayback.js",
  "sim/matchReadout.js",
  "sim/matchSession.js",
  "sim/matchStats.js",
  "sim/matchWorker.js",
  "sim/materials.js",
  "sim/migrate.js",
  "sim/personality.js",
  "sim/playerMood.js",
  "sim/playerPresentation.js",
  "sim/players.js",
  "sim/recruiting.js",
  "sim/rivals.js",
  "sim/rng.js",
  "sim/save.js",
  "sim/schoolNames.js",
  "sim/schoolTactics.js",
  "sim/seasonProfile.js",
  "sim/seasonReview.js",
  "sim/seasonTransition.js",
  "sim/stagedCup.js",
  "sim/standing.js",
  "sim/startConditions.js",
  "sim/state.js",
  "sim/store.js",
  "sim/suspensions.js",
  "sim/training.js",
  "sim/trainingAdvice.js",
  "sim/trainingFocus.js",
  "sim/traits.js",
  "sim/venue.js",
  "sim/yearGoals.js",
  "sim/youthAbility.js",
  "sim/zoneLayout.js",
  "ui/abilityLabels.js",
  "ui/actions.js",
  "ui/alumni.js",
  "ui/app.js",
  "ui/birthdayPopup.js",
  "ui/breakthroughPopup.js",
  "ui/campCallout.js",
  "ui/campPopup.js",
  "ui/club.js",
  "ui/coach.css",
  "ui/coachParts.js",
  "ui/cohesionReadout.js",
  "ui/compEndPopup.js",
  "ui/conversion.js",
  "ui/dashboard.css",
  "ui/dashboard.js",
  "ui/deployInfo.js",
  "ui/diag.js",
  "ui/fatigueBubble.js",
  "ui/fitnessPlanning.js",
  "ui/focusPicker.js",
  "ui/formationFamiliarity.js",
  "ui/game.css",
  "ui/goalOverlay.js",
  "ui/growthChart.js",
  "ui/growthTrail.js",
  "ui/icons/game-192.png",
  "ui/icons/game-512.png",
  "ui/importantMatch.js",
  "ui/interactionHistory.js",
  "ui/lateGame.js",
  "ui/leagueLines.js",
  "ui/lineupCohesion.js",
  "ui/liveZones.js",
  "ui/match3d.js",
  "ui/matchFitness.js",
  "ui/matchPlans.js",
  "ui/matchStats.js",
  "ui/matchStrength.js",
  "ui/matches.css",
  "ui/matches.js",
  "ui/operations.js",
  "ui/opponentInfo.js",
  "ui/personalInstr.js",
  "ui/pitchNames.js",
  "ui/pkBoard.js",
  "ui/playerActions.js",
  "ui/playerLabel.js",
  "ui/playerMood.js",
  "ui/players.css",
  "ui/players.js",
  "ui/portrait.js",
  "ui/preferences.js",
  "ui/pwa.js",
  "ui/recruiting.css",
  "ui/recruiting.js",
  "ui/resultOverlay.js",
  "ui/schedule.js",
  "ui/seasonReview.js",
  "ui/start.js",
  "ui/startGame.js",
  "ui/substitutions.js",
  "ui/tactics.js",
  "ui/theme.js",
  "ui/themeTokens.js",
  "ui/training.css",
  "ui/training.js",
  "ui/trainingPicture.js",
  "ui/trainingScene.css",
  "ui/trainingScene.js",
  "ui/traitReadout.js",
  "ui/vendor/hooks.module.js",
  "ui/vendor/htm.module.js",
  "ui/vendor/preact-htm.js",
  "ui/vendor/preact.module.js"
];
// END ASSETS
const CACHE=`hsf-game-${VERSION}`;
const urls=ASSETS.map(path=>new URL(path,self.location.href).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // 途中失敗ではactivateしない。旧版のキャッシュ・セーブには触らない。
  await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  // 更新時はゲーム画面が1枚であることを確認済み。通常の初回/全画面終了後も安全。
  for(const name of await caches.keys()) if(name.startsWith('hsf-game-')&&name!==CACHE)await caches.delete(name);
  // claimしない。読み込み中の旧版ページに新しい資産を混ぜない。
})()));
self.addEventListener('message',event=>{
  if(event.data!=='activate')return;
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const games=clients.filter(client=>new URL(client.url).pathname===new URL('./game.html',self.location.href).pathname);
    if(games.length>1){event.ports[0]?.postMessage('busy');return;}
    await self.skipWaiting();
    // 待機Workerのstateがactivatedになるまでページ側が待つ。
    event.ports[0]?.postMessage('ready');
  })());
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
  const canonical=new URL(url.pathname,self.location.origin).href;
  // game.htmlのdebugクエリと既存store.js?v=2のみ同じ配布資産に正規化。
  if(!urls.includes(canonical))return;
  event.respondWith((async()=>{
    const gameURL=new URL('./game.html',self.location.href).pathname;
    const workerURL=new URL('./sim/matchWorker.js',self.location.href).pathname;
    const client=event.clientId?await self.clients.get(event.clientId):null;
    const owner=client?new URL(client.url).pathname:'';
    // Workerの依存も配信するためscopeはルート。ツール・資料の要求は常に通常通信へ渡す。
    const gameNavigation=event.request.mode==='navigate'&&url.pathname===gameURL;
    const gameWorker=url.pathname===workerURL&&event.request.destination==='worker';
    if(!gameNavigation&&!gameWorker&&owner!==gameURL&&owner!==workerURL)return fetch(event.request);
    const cache=await caches.open(CACHE),cached=await cache.match(canonical);
    return cached||fetch(event.request);
  })());
});
