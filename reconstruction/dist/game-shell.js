import {
  FIGHT_TICK_RATE,
                   
} from './fight-config.js';
import {
  INPUT_BUTTON,
  ReplayPlayer,
  ReplayRecorder,
  makeInput,
                  
                   
                    
} from './fight-input.js';
                                                           
import {
  DEFAULT_STAGE_BOUNDS,
  FightSimulation,
                  
                               
} from './fight-simulation.js';
                                                       
import {
  OPTION_DEFINITIONS,
  getOptionChoiceLabel,
  getResolution,
  optionsRoundSeconds,
                   
                     
                    
} from './game-options.js';
                                                                                          
import { TransitionController } from './game-transitions.js';
import {
  arcadeEndingScriptCandidates,
  arcadeStartScriptCandidates,
  arcadeStageScriptCandidates,
  arcadeTableKey,
  arcadeWinQuoteCandidates,
  ArcadeSession,
  StoryPlayer,
                        
                         
                      
} from './story.js';
import {
  findCharacterEntry,
  findStageEntry,
  selectWinQuote,
                      
                        
                     
                 
                 
                  
                      
                     
                
                    
} from './game-content.js';

                         
           
              
                
                
                 
             
               
                  
             
                  
           
            
           
                 
            
            
             
              
               

                         
        
          
          
           
             
            
           
               
               
                 
                 
                  
           
           

                                                          
                                                                                                           
                                                                
                                                            

                                     
                      
                     
                       
 

                                       
                                                                   
                                                                        
                                                              
                                                                                                      
                                              
 

                                   
                      
                     
                       
                     
                       
                     
                      
                      
                       
                           
                      
                       
                        
                       
                        
                       
                        
                            
                     
                     
                             
                          
 

export const DEFAULT_TRAINING_SETTINGS                   = Object.freeze({
  enemyStatus: 0,
  playerLife: 0,
  magicCircuit: 0,
  guardGauge: 0,
  guardQuality: 0,
  counterHit: 0,
  criticalHit: 0,
  enemyAction: 0,
  enemyDefence: 0,
  enemyDefenceType: 0,
  airRecovery: 0,
  downRecovery: 0,
  throwRecovery: 0,
  reduceDamage: 0,
  attackDisplay: 0,
  inputDisplay: 0,
  statusDisplay: 1,
  replayTimeDisplay: 0,
  replayType: 0,
  replaySlot: 0,
  dummyRecordingSlot: 0,
  dummyRecording: false,
});

                               
             
                
                      
                 
                   
                  
 

                                    
                            
                                
                     
                              
 

                                
                   
                        
                        
                    
                              
                                  
                                    
                             
                    
                              
                  
                 
                                    
                                      
                      
                        
                        
 

                               
             
                
                      
                   
 

                              
                   
                        
                        
                    
                             
                     
                         
                             
                              
                            
                 
                          
                           
                     
                                      
                    
 

                             
                 
                       
                                  
                        
 

                               
                                                                   
                    
                                
 

                                
                         
                         
                            
                                
                     
               
                    
                        
                            
                     
 

                                  
                            
                      
                             
                           
                                                       
                       
 

                                        
                               
                       
                   
                             
                                 
                            
                                                                                                                    
                                       
                                    
                         
                             
                     
                     
                    
                              
 

const OPTION_ACTION_ROWS = [
  { id: 'ChangeScreen', label: 'CHANGE SCREEN', description: 'Apply resolution and screen mode.' },
  { id: 'Default', label: 'DEFAULT', description: 'Restore default option values.' },
  { id: 'KeyConfig', label: 'KEY CONFIG', description: 'Edit keyboard and controller mappings.' },
  { id: 'Exit', label: 'EXIT', description: 'Return to the main menu.' },
];

function cloneSelection(selection                    )                     {
  return { ...selection };
}

function finiteRoundSeconds(options             )         {
  const seconds = optionsRoundSeconds(options);
  return Number.isFinite(seconds) ? seconds : 9999;
}

function makeReplayHeader(
  mode            ,
  p1                   ,
  p2                   ,
  stage            ,
  rules            ,
  seed        ,
)               {
  return {
    version: 1,
    tickRate: FIGHT_TICK_RATE,
    stage: stage.key,
    p1Character: p1.character.key,
    p2Character: p2.character.key,
    p1Style: p1.selection.styleIndex,
    p2Style: p2.selection.styleIndex,
    roundsToWin: rules.roundsToWin,
    roundSeconds: Number.isFinite(rules.roundSeconds) ? rules.roundSeconds : 9999,
    seed,
    configHash: `mbaacc-${mode}-v1`,
  };
}

function trainingChoiceValue(settings                  , key        )         {
  switch (key) {
    case 'ENEMY_STATUS': return settings.enemyStatus;
    case 'PS_LIFE': return settings.playerLife;
    case 'PS_MAGIC_CIRCUIT': return settings.magicCircuit;
    case 'PS_GUARD_GAUGE': return settings.guardGauge;
    case 'PS_GUARD_QUALITY': return settings.guardQuality;
    case 'PS_COUNTER_HIT': return settings.counterHit;
    case 'PS_CRITICAL_HIT': return settings.criticalHit;
    case 'ES_ENEMY_ACTION': return settings.enemyAction;
    case 'ES_ENEMY_DEFENCE': return settings.enemyDefence;
    case 'ES_ENEMY_DEFENCETYPE': return settings.enemyDefenceType;
    case 'ES_AIR_RECOVERY': return settings.airRecovery;
    case 'ES_DOWN_RECOVERY': return settings.downRecovery;
    case 'ES_THROW_RECOVERY': return settings.throwRecovery;
    case 'ES_REDUCE_DAMAGE': return settings.reduceDamage;
    case 'TD_ATTACK_DISPLAY': return settings.attackDisplay;
    case 'TD_INPUT_DISPLAY': return settings.inputDisplay;
    case 'DS_REPLAY_TIME_DISPLAY': return settings.replayTimeDisplay;
    case 'DS_REPLAY_TYPE': return settings.replayType;
    case 'DS_REPLAY_SLOT': return settings.replaySlot;
    case 'DUMMY_RECORDING_SLOT': return settings.dummyRecordingSlot;
    default: return 0;
  }
}

function setTrainingChoiceValue(settings                  , key        , value        )       {
  switch (key) {
    case 'ENEMY_STATUS': settings.enemyStatus = value; break;
    case 'PS_LIFE': settings.playerLife = value; break;
    case 'PS_MAGIC_CIRCUIT': settings.magicCircuit = value; break;
    case 'PS_GUARD_GAUGE': settings.guardGauge = value; break;
    case 'PS_GUARD_QUALITY': settings.guardQuality = value; break;
    case 'PS_COUNTER_HIT': settings.counterHit = value; break;
    case 'PS_CRITICAL_HIT': settings.criticalHit = value; break;
    case 'ES_ENEMY_ACTION': settings.enemyAction = value; break;
    case 'ES_ENEMY_DEFENCE': settings.enemyDefence = value; break;
    case 'ES_ENEMY_DEFENCETYPE': settings.enemyDefenceType = value; break;
    case 'ES_AIR_RECOVERY': settings.airRecovery = value; break;
    case 'ES_DOWN_RECOVERY': settings.downRecovery = value; break;
    case 'ES_THROW_RECOVERY': settings.throwRecovery = value; break;
    case 'ES_REDUCE_DAMAGE': settings.reduceDamage = value; break;
    case 'TD_ATTACK_DISPLAY': settings.attackDisplay = value; break;
    case 'TD_INPUT_DISPLAY': settings.inputDisplay = value; break;
    case 'DS_REPLAY_TIME_DISPLAY': settings.replayTimeDisplay = value; break;
    case 'DS_REPLAY_TYPE': settings.replayType = value; break;
    case 'DS_REPLAY_SLOT': settings.replaySlot = value; break;
    case 'DUMMY_RECORDING_SLOT': settings.dummyRecordingSlot = value; break;
    default: break;
  }
}

function makeTrainingGroup(key        , label        , count        )                {
  const choices                   = [];
  for (let value = 0; value < count; value += 1) {
    choices.push({ key: `${key}_${value}`, value, label: String(value), description: '' });
  }
  return { key, label, description: '', choices };
}

const DEFAULT_TRAINING_GROUPS                  = [
  makeTrainingGroup('ENEMY_STATUS', 'ENEMY STATUS', 6),
  makeTrainingGroup('PS_LIFE', 'PLAYER LIFE', 5),
  makeTrainingGroup('PS_MAGIC_CIRCUIT', 'MAGIC CIRCUIT', 4),
  makeTrainingGroup('PS_GUARD_GAUGE', 'GUARD GAUGE', 5),
  makeTrainingGroup('PS_GUARD_QUALITY', 'GUARD QUALITY', 5),
  makeTrainingGroup('PS_COUNTER_HIT', 'COUNTER HIT', 7),
  makeTrainingGroup('PS_CRITICAL_HIT', 'CRITICAL HIT', 2),
  makeTrainingGroup('ES_ENEMY_ACTION', 'ENEMY ACTION', 9),
  makeTrainingGroup('ES_ENEMY_DEFENCE', 'ENEMY DEFENCE', 6),
  makeTrainingGroup('ES_ENEMY_DEFENCETYPE', 'ENEMY DEFENCE TYPE', 3),
  makeTrainingGroup('ES_AIR_RECOVERY', 'AIR RECOVERY', 6),
  makeTrainingGroup('ES_DOWN_RECOVERY', 'DOWN RECOVERY', 6),
  makeTrainingGroup('ES_THROW_RECOVERY', 'THROW RECOVERY', 7),
  makeTrainingGroup('ES_REDUCE_DAMAGE', 'REDUCE DAMAGE', 3),
  makeTrainingGroup('TD_ATTACK_DISPLAY', 'ATTACK DISPLAY', 3),
  makeTrainingGroup('TD_INPUT_DISPLAY', 'INPUT DISPLAY', 3),
  makeTrainingGroup('DS_REPLAY_TIME_DISPLAY', 'REPLAY TIME DISPLAY', 2),
  makeTrainingGroup('DS_REPLAY_TYPE', 'REPLAY TYPE', 3),
  makeTrainingGroup('DS_REPLAY_SLOT', 'REPLAY SLOT', 2),
  makeTrainingGroup('DUMMY_RECORDING_SLOT', 'DUMMY RECORDING SLOT', 10),
];

const PALETTE_COUNT = 64;

export class GameShell {
           characters                  ;
           stages              ;
           menus           ;
           optionsStore              ;
           recordsStore                  ;
           transitions                      ;
           fightConfig                    ;
           characterProvider                                            ;
           storyProvider                             ;
           audio                       ;
           trainingGroups                 ;
           rng              ;
           now              ;
           exit                     ;
           compiledCache                                ;
  screen             ;
  previousScreen             ;
  mainCursor        ;
  versusCursor        ;
  optionsCursor        ;
  keyConfigCursor                                   ;
  trainingCursor        ;
  trainingSettings                  ;
  rankingCursor        ;
  replayCursor        ;
  replayEntries                   ;
  charSelect                 ;
  charSelectReturnScreen             ;
  stageCursor        ;
  stageSelectReturnScreen             ;
  arcade                      ;
  battle                      ;
  storyPlayer                    ;
  storyContext                     ;
  pause            ;
  result                    ;
  credits                                                                        ;
  message        ;
  inputs                          ;
          matchCounter        ;
          asyncGeneration        ;

  constructor(dependencies                       ) {
    this.characters = dependencies.characters;
    this.stages = dependencies.stages;
    this.menus = dependencies.menus;
    this.optionsStore = dependencies.optionsStore;
    this.recordsStore = dependencies.recordsStore;
    this.fightConfig = dependencies.fightConfig ?? null;
    this.characterProvider = dependencies.characterProvider;
    this.storyProvider = dependencies.storyProvider ?? null;
    this.transitions = dependencies.transition ?? new TransitionController();
    this.audio = dependencies.audio ?? null;
    this.trainingGroups = (dependencies.trainingGroups                               )?.slice() ?? DEFAULT_TRAINING_GROUPS.slice();
    this.rng = dependencies.rng ?? Math.random;
    this.now = dependencies.now ?? (() => new Date().toISOString());
    this.exit = dependencies.exit ?? null;
    this.compiledCache = new Map();
    this.screen = dependencies.initialScreen ?? 'title';
    this.previousScreen = 'title';
    this.mainCursor = 0;
    this.versusCursor = 0;
    this.optionsCursor = 0;
    this.keyConfigCursor = { player: 0, value: 0 };
    this.trainingCursor = 0;
    this.trainingSettings = { ...DEFAULT_TRAINING_SETTINGS };
    this.rankingCursor = 0;
    this.replayCursor = 0;
    this.replayEntries = [];
    this.charSelectReturnScreen = 'mainMenu';
    this.stageCursor = 0;
    this.stageSelectReturnScreen = 'charSelect';
    this.arcade = null;
    this.battle = null;
    this.storyPlayer = null;
    this.storyContext = null;
    this.pause = { cursor: 0, rows: [], commandList: [], commandCursor: 0 };
    this.result = null;
    this.credits = null;
    this.message = '';
    this.inputs = [makeInput(), makeInput()];
    this.matchCounter = 0;
    this.asyncGeneration = 0;
    const defaults = this.defaultSelection(0);
    this.charSelect = {
      mode: 'pvp',
      activePlayer: 0,
      locked: [false, false],
      cursor: [this.findSelectableIndex(defaults.characterNo), 0],
      selections: [cloneSelection(defaults), cloneSelection(defaults)],
      paletteIndex: 0,
    };
    this.audio?.applyOptionVolumes(this.options.bgmVolume, this.options.seVolume);
  }

  get options()              {
    return this.optionsStore.options;
  }

  get selectableCharacters()                   {
    return this.characters.filter((entry) => entry.selectable);
  }

  get selectableStages()               {
    return this.stages.filter((stage) => stage.selectable);
  }

  get keyConfig()                                                    {
    return this.optionsStore.keyConfig;
  }

  get mainMenuRows()                 {
    return this.menus.main.map((entry) => ({
      id: entry.key,
      label: entry.label,
      description: entry.description,
      enabled: entry.enabled,
    }));
  }

  get versusMenuRows()                 {
    return this.menus.versus.map((entry) => ({
      id: entry.key,
      label: entry.label,
      description: entry.description,
      enabled: entry.enabled,
    }));
  }

  defaultSelection(characterNo        )                     {
    const available = this.selectableCharacters;
    const character = available.find((entry) => entry.slot === characterNo) ?? available.find((entry) => entry.slot === 1) ?? available[0];
    if (!character) {
      return { characterNo, styleIndex: 0, paletteIndex: 0 };
    }
    return { characterNo: character.slot, styleIndex: 0, paletteIndex: 0 };
  }

  findSelectableIndex(characterNo        )         {
    const available = this.selectableCharacters;
    const index = available.findIndex((entry) => entry.slot === characterNo);
    return index >= 0 ? index : 0;
  }

  characterForSelection(selection                    )                        {
    return findCharacterEntry(this.characters, selection.characterNo);
  }

  stageForId(id        )                    {
    return findStageEntry(this.stages, id);
  }

  openScreen(next             , withTransition = true)       {
    if (next === this.screen) return;
    const previous = this.screen;
    this.previousScreen = previous;
    this.screen = next;
    this.message = '';
    if (withTransition) {
      this.transitions.transitionScreen(previous, next, 18);
    }
  }

  async preloadCharacter(entry                , styleIndex = 0)                             {
    const cacheKey = `${entry.slot}:${styleIndex}`;
    const cached = this.compiledCache.get(cacheKey);
    if (cached) return cached;
    if (!this.characterProvider) {
      throw new Error('no compiled-character provider is configured');
    }
    const compiled = await this.characterProvider(entry, styleIndex);
    if (!compiled || !Array.isArray(compiled.animations)) {
      throw new Error(`invalid compiled character for ${entry.key}`);
    }
    this.compiledCache.set(cacheKey, compiled);
    return compiled;
  }

          async resolveParticipant(selection                    , allowNonselectable = false)                             {
    const character = findCharacterEntry(this.characters, selection.characterNo);
    if (!character) {
      throw new Error(`character slot ${selection.characterNo} not found`);
    }
    if (!character.selectable && !allowNonselectable) {
      throw new Error(`character ${character.name} is not selectable`);
    }
    if (character.assetStatus === 'missing' || !character.cg || !character.ha6) {
      throw new Error(`character ${character.name} has no playable assets`);
    }
    const styleLabel = character.styles[selection.styleIndex]?.label ?? 'Crescent';
    const compiled = await this.preloadCharacter(character, selection.styleIndex);
    return {
      character,
      selection: cloneSelection(selection),
      styleLabel,
      compiled,
    };
  }

  optionRows()                 {
    const rows                 = OPTION_DEFINITIONS.map((definition) => ({
      id: definition.key,
      label: definition.label,
      description: definition.label,
      value: getOptionChoiceLabel(definition.key, this.options[definition.key]),
      enabled: true,
      action: 'option',
    }));
    for (const action of OPTION_ACTION_ROWS) {
      rows.push({
        id: action.id,
        label: action.label,
        description: action.description,
        enabled: true,
        action: action.id,
      });
    }
    return rows;
  }

  characterSelectRows()                 {
    return this.selectableCharacters.map((entry, index) => ({
      id: String(entry.slot),
      label: entry.displayName,
      description: `${entry.name} - ${entry.assetStatus}`,
      value: String(index),
      enabled: entry.selectable,
    }));
  }

  stageSelectRows()                 {
    return this.selectableStages.map((stage) => ({
      id: String(stage.id),
      label: `STAGE ${String(stage.id).padStart(2, '0')}`,
      description: stage.dataFile,
      value: stage.dataFile,
      enabled: stage.selectable,
    }));
  }

  keyConfigRows()                 {
    const rows                 = [];
    for (let player = 0; player < 4; player += 1) {
      const entry = this.keyConfig.players[player];
      for (let valueIndex = 0; valueIndex < 24; valueIndex += 1) {
        rows.push({
          id: `P${player}_Val${String(valueIndex).padStart(2, '0')}`,
          label: `P${player} BUTTON ${String(valueIndex).padStart(2, '0')}`,
          description: entry?.name || `Player ${player + 1}`,
          value: String(entry?.values[valueIndex] ?? 0),
          enabled: true,
        });
      }
    }
    return rows;
  }

  trainingRows()                 {
    const rows                 = [];
    for (const group of this.trainingGroups) {
      if (group.choices.length === 0) continue;
      const value = trainingChoiceValue(this.trainingSettings, group.key);
      const choice = group.choices.find((entry) => entry.value === value);
      rows.push({
        id: group.key,
        label: group.label,
        description: group.description,
        value: choice?.label ?? String(value),
        enabled: true,
        action: 'training-value',
      });
    }
    rows.push(
      {
        id: 'DUMMY_RECORDING',
        label: 'DUMMY RECORDING',
        description: 'Start or stop dummy recording.',
        value: this.trainingSettings.dummyRecording ? 'RECORDING' : 'OFF',
        enabled: true,
        action: 'training-action',
      },
      {
        id: 'COMMAND_LIST',
        label: 'COMMAND LIST',
        description: 'View command list.',
        enabled: true,
        action: 'training-action',
      },
      {
        id: 'VIEW_SCREEN',
        label: 'VIEW SCREEN',
        description: 'Return to training.',
        enabled: true,
        action: 'training-action',
      },
      {
        id: 'RESTART',
        label: 'RESTART',
        description: 'Restart training.',
        enabled: true,
        action: 'training-action',
      },
      {
        id: 'CHARACTER_SELECT',
        label: 'CHARACTER SELECT',
        description: 'Return to character selection.',
        enabled: true,
        action: 'training-action',
      },
      {
        id: 'EXIT',
        label: 'EXIT',
        description: 'Return to main menu.',
        enabled: true,
        action: 'training-action',
      },
    );
    return rows;
  }

  resultRows()                 {
    return this.result
      ? this.result.actions.map((action) => ({
        id: action.id,
        label: action.label,
        description: action.description,
        enabled: action.enabled,
      }))
      : [];
  }

  rankingRows()                 {
    return this.recordsStore.listRankings().map((record, index) => ({
      id: record.id,
      label: `${String(index + 1).padStart(2, '0')}. ${record.name}`,
      description: `${record.characterName} - difficulty ${record.difficulty + 1}`,
      value: String(record.score),
      enabled: true,
    }));
  }

  replayRows()                 {
    const rows                 = this.replayEntries.map((entry) => ({
      id: String(entry.slot),
      label: `${String(entry.slot).padStart(2, '0')} ${entry.name}`,
      description: `${entry.characterP1} vs ${entry.characterP2} - ${entry.stage}`,
      value: `${entry.frameCount} frames`,
      enabled: true,
    }));
    rows.push({
      id: 'RETURN',
      label: 'RETURN',
      description: 'Return to previous menu.',
      enabled: true,
    });
    return rows;
  }

          moveWrapped(cursor        , delta        , count        )         {
    if (count <= 0) return 0;
    return ((cursor + delta) % count + count) % count;
  }

          findStageIndex(stageId        )         {
    const index = this.selectableStages.findIndex((stage) => stage.id === stageId);
    return index >= 0 ? index : 0;
  }

  openCharacterSelect(mode                     )       {
    this.charSelectReturnScreen = this.screen === 'versusMenu' ? 'versusMenu' : 'mainMenu';
    const defaultSelection = this.defaultSelection(1);
    const defaultIndex = this.findSelectableIndex(defaultSelection.characterNo);
    this.charSelect = {
      mode,
      activePlayer: 0,
      locked: [false, false],
      cursor: [defaultIndex, defaultIndex],
      selections: [cloneSelection(defaultSelection), cloneSelection(defaultSelection)],
      paletteIndex: 0,
    };
    this.openScreen('charSelect');
  }

  openStageSelect()       {
    this.stageCursor = this.findStageIndex(1);
    this.stageSelectReturnScreen = 'charSelect';
    this.openScreen('stageSelect');
  }

  openOptions()       {
    this.optionsCursor = 0;
    this.openScreen('options');
  }

  openKeyConfig()       {
    this.keyConfigCursor = { player: 0, value: 0 };
    this.openScreen('keyConfig');
  }

  openRanking()       {
    this.rankingCursor = 0;
    this.openScreen('ranking');
  }

  openReplaySelect(returnScreen              = 'versusMenu')       {
    this.replayEntries = this.recordsStore.listReplays();
    this.replayCursor = 0;
    this.openScreen('replaySelect');
    this.previousScreen = returnScreen;
  }

          applyAudioVolumes()       {
    this.audio?.applyOptionVolumes(this.options.bgmVolume, this.options.seVolume);
  }

          applyDisplaySettings()         {
    const resolution = getResolution(this.options.resolution);
    const mode = this.options.screenMode === 0 ? 'FULL SCREEN' : 'WINDOW';
    return `${resolution.label} ${mode}`;
  }

          updateCharSelection()       {
    const active = this.charSelect.activePlayer;
    const entry = this.selectableCharacters[this.charSelect.cursor[active]];
    if (!entry) return;
    const selection = this.charSelect.selections[active];
    selection.characterNo = entry.slot;
    selection.styleIndex = Math.max(0, Math.min(2, selection.styleIndex));
    selection.paletteIndex = Math.max(0, Math.min(PALETTE_COUNT - 1, selection.paletteIndex));
  }

          setCharCursor(index        )       {
    const count = this.selectableCharacters.length;
    if (count === 0) return;
    this.charSelect.cursor[this.charSelect.activePlayer] = Math.max(0, Math.min(count - 1, index));
    this.updateCharSelection();
  }

          buildPauseRows()                 {
    const mode = this.battle?.mode ?? 'pvp';
    const rows                 = [
      { id: 'CONTINUE', label: 'CONTINUE', description: 'Return to game.', enabled: true },
      { id: 'COMMAND_LIST', label: 'COMMAND LIST', description: 'View command list.', enabled: true },
      { id: 'VIEW_SCREEN', label: 'VIEW SCREEN', description: 'View game screen.', enabled: true },
    ];
    if (mode === 'replay' || mode === 'cvc') {
      rows.push(
        { id: 'RETURN_REPLAY_FILE_SELECT', label: 'REPLAY FILE SELECT', description: 'Return to replay selection.', enabled: true },
        { id: 'RETURN_TITLE', label: 'RETURN TO TITLE', description: 'Return to main menu.', enabled: true },
      );
      return rows;
    }
    if (mode === 'training') {
      rows.push(
        { id: 'CHARACTER_SELECT', label: 'CHARACTER SELECT', description: 'Return to character selection.', enabled: true },
        { id: 'RESET_ROUND', label: 'RESET ROUND', description: 'Reset the current round.', enabled: true },
        { id: 'RESTART', label: 'RESTART', description: 'Restart training.', enabled: true },
        { id: 'EXIT', label: 'EXIT', description: 'Return to main menu.', enabled: true },
      );
      return rows;
    }
    rows.push(
      { id: 'CHARACTER_SELECT', label: 'CHARACTER SELECT', description: 'Return to character selection.', enabled: true },
      { id: 'RESET_ROUND', label: 'RESET ROUND', description: 'Play from the start of the round.', enabled: true },
      { id: 'NEXT_ROUND', label: 'NEXT ROUND', description: 'Play from the start of the next round.', enabled: true },
      { id: 'PREVIOUS_ROUND', label: 'PREVIOUS ROUND', description: 'Play from the start of the previous round.', enabled: true },
      { id: 'RETURN_TITLE', label: 'RETURN TO TITLE', description: 'Return to main menu.', enabled: true },
    );
    return rows;
  }

  openPause()       {
    if (!this.battle || this.screen !== 'battle') return;
    this.battle.paused = true;
    if (this.battle.mode === 'training') {
      this.trainingCursor = 0;
      this.openScreen('trainingMenu');
      return;
    }
    this.pause = {
      cursor: 0,
      rows: this.buildPauseRows(),
      commandList: this.pause.commandList,
      commandCursor: 0,
    };
    this.openScreen('pause');
  }

  closePause()       {
    if (this.battle) this.battle.paused = false;
    this.openScreen('battle');
  }

  async loadCommandListForBattle()                              {
    if (!this.battle || !this.storyProvider?.loadCommandList) return [];
    const list = await this.storyProvider.loadCommandList(this.battle.p1.character, this.battle.p1.selection.styleIndex);
    return list ?? [];
  }

          async handleOptionsAction(action             )                {
    const rows = this.optionRows();
    if (action === 'up' || action === 'down') {
      this.optionsCursor = this.moveWrapped(this.optionsCursor, action === 'up' ? -1 : 1, rows.length);
      return;
    }
    const row = rows[this.optionsCursor];
    if (!row) return;
    if (action === 'left' || action === 'right') {
      if (row.action === 'option') {
        this.optionsStore.cycleOption(row.id                 , action === 'left' ? -1 : 1);
        this.applyAudioVolumes();
      }
      return;
    }
    if (action === 'cancel') {
      this.openScreen('mainMenu');
      return;
    }
    if (action !== 'confirm') return;
    if (row.action === 'option') {
      this.optionsStore.cycleOption(row.id                 , 1);
      this.applyAudioVolumes();
      return;
    }
    switch (row.action) {
      case 'ChangeScreen':
        this.message = `SCREEN: ${this.applyDisplaySettings()}`;
        break;
      case 'Default':
        this.optionsStore.reset();
        this.applyAudioVolumes();
        this.message = 'DEFAULT OPTIONS RESTORED';
        break;
      case 'KeyConfig':
        this.openKeyConfig();
        break;
      case 'Exit':
        this.openScreen('mainMenu');
        break;
      default:
        break;
    }
  }

          handleKeyConfigAction(action             )       {
    const rows = this.keyConfigRows();
    let index = this.keyConfigCursor.player * 24 + this.keyConfigCursor.value;
    if (action === 'up' || action === 'down') {
      index = this.moveWrapped(index, action === 'up' ? -1 : 1, rows.length);
    } else if (action === 'left' || action === 'right' || action === 'confirm') {
      const current = rows[index]?.value ? Number(rows[index] .value) : 0;
      const next = action === 'left'
        ? (current <= 0 ? 255 : current - 1)
        : (current >= 255 ? 0 : current + 1);
      this.optionsStore.setKeyBinding(this.keyConfigCursor.player, this.keyConfigCursor.value, next);
    } else if (action === 'switchPlayer') {
      this.keyConfigCursor.player = (this.keyConfigCursor.player + 1) % 4;
      return;
    } else if (action === 'cancel') {
      this.openScreen('options');
      return;
    }
    this.keyConfigCursor = {
      player: Math.floor(index / 24),
      value: index % 24,
    };
  }

          async handleTrainingMenuAction(action             )                {
    const rows = this.trainingRows();
    if (action === 'up' || action === 'down') {
      this.trainingCursor = this.moveWrapped(this.trainingCursor, action === 'up' ? -1 : 1, rows.length);
      return;
    }
    if (action === 'cancel') {
      this.closePause();
      return;
    }
    const row = rows[this.trainingCursor];
    if (!row) return;
    if (row.action === 'training-value') {
      if (action === 'left' || action === 'right' || action === 'confirm') {
        const group = this.trainingGroups.find((entry) => entry.key === row.id);
        if (group && group.choices.length > 0) {
          const current = trainingChoiceValue(this.trainingSettings, group.key);
          const index = group.choices.findIndex((choice) => choice.value === current);
          const delta = action === 'left' ? -1 : 1;
          const next = group.choices[((index + delta) % group.choices.length + group.choices.length) % group.choices.length] ;
          setTrainingChoiceValue(this.trainingSettings, group.key, next.value);
          this.applyTrainingSettings();
        }
      }
      return;
    }
    if (action !== 'confirm') return;
    switch (row.id) {
      case 'DUMMY_RECORDING':
        this.trainingSettings.dummyRecording = !this.trainingSettings.dummyRecording;
        break;
      case 'COMMAND_LIST':
        this.pause.commandList = await this.loadCommandListForBattle();
        this.pause.commandCursor = 0;
        this.openScreen('commandList');
        break;
      case 'VIEW_SCREEN':
        this.closePause();
        break;
      case 'RESTART':
        if (this.battle) {
          this.battle.simulation.resetMatch();
          this.applyTrainingSettings();
        }
        this.closePause();
        break;
      case 'CHARACTER_SELECT':
        this.endBattle();
        this.openCharacterSelect('training');
        break;
      case 'EXIT':
        this.endBattle();
        this.openScreen('mainMenu');
        break;
      default:
        break;
    }
  }

          async handlePauseAction(action             )                {
    if (action === 'up' || action === 'down') {
      this.pause.cursor = this.moveWrapped(this.pause.cursor, action === 'up' ? -1 : 1, this.pause.rows.length);
      return;
    }
    if (action === 'cancel') {
      this.closePause();
      return;
    }
    if (action === 'switchPlayer') {
      this.pause.cursor = Math.max(0, this.pause.cursor - 1);
      return;
    }
    if (action !== 'confirm') return;
    const row = this.pause.rows[this.pause.cursor];
    if (!row || !this.battle) return;
    switch (row.id) {
      case 'CONTINUE':
      case 'VIEW_SCREEN':
        this.closePause();
        break;
      case 'COMMAND_LIST':
        this.pause.commandList = await this.loadCommandListForBattle();
        this.pause.commandCursor = 0;
        this.openScreen('commandList');
        break;
      case 'CHARACTER_SELECT': {
        const mode = this.battle.mode                       ;
        this.endBattle();
        this.openCharacterSelect(mode === 'arcade' ? 'pvp' : mode);
        break;
      }
      case 'RETURN_TITLE':
        this.endBattle();
        this.openScreen('mainMenu');
        break;
      case 'RESET_ROUND':
        this.battle.simulation.startRound(false);
        this.closePause();
        break;
      case 'NEXT_ROUND':
        this.battle.simulation.round = Math.max(1, this.battle.simulation.round + 1);
        this.battle.simulation.startRound(true);
        this.closePause();
        break;
      case 'PREVIOUS_ROUND':
        this.battle.simulation.round = Math.max(1, this.battle.simulation.round - 1);
        this.battle.simulation.startRound(true);
        this.closePause();
        break;
      case 'RETURN_REPLAY_FILE_SELECT':
        this.endBattle();
        this.openReplaySelect('versusMenu');
        break;
      case 'RESTART':
      case 'EXIT':
        this.closePause();
        break;
      default:
        break;
    }
  }

          async handleResultAction(action             )                {
    if (!this.result) return;
    if (action === 'up' || action === 'down') {
      this.result.cursor = this.moveWrapped(this.result.cursor, action === 'up' ? -1 : 1, this.result.actions.length);
      return;
    }
    if (action !== 'confirm' && action !== 'cancel') return;
    if (action === 'cancel') {
      await this.returnToMenuFromResult();
      return;
    }
    const row = this.result.actions[this.result.cursor];
    if (!row || !row.enabled) return;
    switch (row.id) {
      case 'next': {
        const arcade = this.arcade;
        const result = this.result;
        this.result = null;
        if (!arcade) {
          await this.returnToMenuFromResult();
          return;
        }
        arcade.session.advance();
        if (arcade.session.complete) {
          await this.startArcadeEnding();
        } else {
          await this.startArcadeBattle();
        }
        break;
      }
      case 'retry': {
        const plan = this.arcade?.session.current ?? null;
        this.result = null;
        if (this.arcade && plan) {
          this.arcade.continues += 1;
          await this.buildArcadeBattle(plan);
        }
        break;
      }
      case 'onceAgain':
        await this.rematchCurrentSetup();
        break;
      case 'saveReplay':
        this.saveCurrentReplay();
        break;
      case 'characterSelect': {
        const mode = this.result.mode === 'arcade' ? 'pvp' : this.result.mode;
        this.result = null;
        this.endBattle();
        this.openCharacterSelect(mode === 'training' ? 'training' : mode === 'pvp' || mode === 'cpu' || mode === 'cvc' ? mode : 'pvp');
        break;
      }
      case 'replayFileSelect':
        this.result = null;
        this.endBattle();
        this.openReplaySelect('versusMenu');
        break;
      case 'returnTitle':
      case 'exitVsGame':
        this.result = null;
        this.endBattle();
        this.openScreen(row.id === 'returnTitle' ? 'mainMenu' : 'versusMenu');
        break;
      default:
        break;
    }
  }

          async returnToMenuFromResult()                {
    this.result = null;
    this.endBattle();
    this.openScreen('mainMenu');
  }

  async press(action             )                {
    if (action === 'debug') {
      if (this.battle) this.battle.debug = !this.battle.debug;
      return;
    }
    if (action === 'skip' && this.screen === 'story' && this.storyPlayer) {
      await this.skipStory();
      return;
    }
    switch (this.screen) {
      case 'title':
        if (action === 'confirm') this.openScreen('mainMenu');
        return;
      case 'mainMenu': {
        if (action === 'up' || action === 'down') {
          this.mainCursor = this.moveWrapped(this.mainCursor, action === 'up' ? -1 : 1, this.mainMenuRows.length);
          return;
        }
        if (action === 'cancel') {
          this.openScreen('title');
          return;
        }
        if (action !== 'confirm') return;
        const row = this.mainMenuRows[this.mainCursor];
        if (!row || !row.enabled) {
          this.message = 'NETWORK MODE IS UNAVAILABLE OFFLINE';
          return;
        }
        switch (row.id) {
          case 'ARCADE_MODE':
            this.openCharacterSelect('arcade');
            break;
          case 'VERSUS':
            this.versusCursor = 0;
            this.openScreen('versusMenu');
            break;
          case 'TRAINING_MODE':
            this.openCharacterSelect('training');
            break;
          case 'OPTION_MODE':
            this.openOptions();
            break;
          case 'RANKING_VIEW':
            this.openRanking();
            break;
          case 'RETURN_TITLE':
            this.openScreen('title');
            break;
          case 'EXIT_GAME':
            if (this.exit) this.exit();
            else this.openScreen('title');
            break;
          default:
            break;
        }
        return;
      }
      case 'versusMenu': {
        if (action === 'up' || action === 'down') {
          this.versusCursor = this.moveWrapped(this.versusCursor, action === 'up' ? -1 : 1, this.versusMenuRows.length);
          return;
        }
        if (action === 'cancel') {
          this.openScreen('mainMenu');
          return;
        }
        if (action !== 'confirm') return;
        const row = this.versusMenuRows[this.versusCursor];
        if (!row) return;
        if (row.id === 'VS_PLAYER') this.openCharacterSelect('pvp');
        else if (row.id === 'VS_CPU') this.openCharacterSelect('cpu');
        else if (row.id === 'VS_CvC') this.openCharacterSelect('cvc');
        else if (row.id === 'VS_REPLAY') this.openReplaySelect('versusMenu');
        else if (row.id === 'VS_RETURN') this.openScreen('mainMenu');
        return;
      }
      case 'charSelect':
        await this.handleCharSelectAction(action);
        return;
      case 'stageSelect':
        await this.handleStageSelectAction(action);
        return;
      case 'options':
        await this.handleOptionsAction(action);
        return;
      case 'keyConfig':
        this.handleKeyConfigAction(action);
        return;
      case 'trainingMenu':
        await this.handleTrainingMenuAction(action);
        return;
      case 'ranking':
        if (action === 'up' || action === 'down') {
          this.rankingCursor = this.moveWrapped(this.rankingCursor, action === 'up' ? -1 : 1, Math.max(1, this.recordsStore.listRankings().length));
        } else if (action === 'cancel' || action === 'confirm') {
          this.openScreen('mainMenu');
        }
        return;
      case 'replaySelect':
        await this.handleReplaySelectAction(action);
        return;
      case 'pause':
        await this.handlePauseAction(action);
        return;
      case 'commandList':
        if (action === 'up' || action === 'down') {
          const count = Math.max(1, this.pause.commandList.length);
          this.pause.commandCursor = this.moveWrapped(this.pause.commandCursor, action === 'up' ? -1 : 1, count);
        } else if (action === 'cancel' || action === 'confirm') {
          if (this.battle?.mode === 'training') this.openScreen('trainingMenu');
          else this.openScreen('pause');
        }
        return;
      case 'result':
        await this.handleResultAction(action);
        return;
      case 'story':
        if (action === 'confirm') {
          if (!this.storyPlayer) return;
          this.storyPlayer.advance();
          if (this.storyPlayer.ended) await this.finishStory();
        } else if (action === 'cancel') {
          await this.skipStory();
        }
        return;
      case 'credits':
        if (action === 'confirm' || action === 'cancel') {
          await this.finishCredits();
        }
        return;
      case 'battle':
        if (action === 'pause' || action === 'cancel') {
          this.openPause();
        }
        return;
      case 'gameOver':
      case 'continue':
        if (action === 'confirm' || action === 'cancel') this.openScreen('mainMenu');
        return;
      default:
        return;
    }
  }

          async handleCharSelectAction(action             )                {
    const active = this.charSelect.activePlayer;
    const count = this.selectableCharacters.length;
    const currentIndex = this.charSelect.cursor[active];
    const columns = 6;
    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      let next = currentIndex;
      if (action === 'left') next = currentIndex - 1;
      else if (action === 'right') next = currentIndex + 1;
      else if (action === 'up') next = currentIndex - columns;
      else next = currentIndex + columns;
      if (next < 0 || next >= count) {
        if (action === 'left' || action === 'up') next = count - 1;
        else next = 0;
      }
      this.setCharCursor(next);
      return;
    }
    if (action === 'stylePrev' || action === 'styleNext') {
      const selection = this.charSelect.selections[active];
      selection.styleIndex = (selection.styleIndex + (action === 'stylePrev' ? 2 : 1)) % 3;
      this.updateCharSelection();
      return;
    }
    if (action === 'palettePrev' || action === 'paletteNext') {
      const selection = this.charSelect.selections[active];
      selection.paletteIndex = (
        selection.paletteIndex + (action === 'palettePrev' ? PALETTE_COUNT - 1 : 1)
      ) % PALETTE_COUNT;
      this.charSelect.paletteIndex = selection.paletteIndex;
      this.updateCharSelection();
      return;
    }
    if (action === 'switchPlayer') {
      if (this.charSelect.activePlayer === 0 && !this.charSelect.locked[0]) {
        this.charSelect.activePlayer = 1;
        this.updateCharSelection();
      } else if (this.charSelect.activePlayer === 1 && !this.charSelect.locked[1]) {
        this.charSelect.activePlayer = 0;
        this.updateCharSelection();
      }
      return;
    }
    if (action === 'cancel') {
      if (this.charSelect.activePlayer === 1 && this.charSelect.locked[0]) {
        this.charSelect.locked[0] = false;
        this.charSelect.activePlayer = 0;
        return;
      }
      this.openScreen(this.charSelectReturnScreen);
      return;
    }
    if (action !== 'confirm') return;
    this.updateCharSelection();
    const mode = this.charSelect.mode;
    const selection = this.charSelect.selections[active];
    if (mode === 'arcade' || mode === 'bossRush' || mode === 'shikiBoss') {
      await this.startArcade(selection, mode === 'arcade' ? 'arcade' : mode);
      return;
    }
    if (active === 0) {
      this.charSelect.locked[0] = true;
      this.charSelect.activePlayer = 1;
      this.charSelect.cursor[1] = this.charSelect.cursor[0];
      this.charSelect.selections[1] = cloneSelection(this.charSelect.selections[0]);
      this.updateCharSelection();
      return;
    }
    this.charSelect.locked[1] = true;
    this.openStageSelect();
  }

          async handleStageSelectAction(action             )                {
    const count = this.selectableStages.length;
    if (count === 0) return;
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
      const columns = 6;
      let next = this.stageCursor;
      if (action === 'left') next -= 1;
      else if (action === 'right') next += 1;
      else if (action === 'up') next -= columns;
      else next += columns;
      if (next < 0 || next >= count) {
        if (action === 'left' || action === 'up') next = count - 1;
        else next = 0;
      }
      this.stageCursor = next;
      return;
    }
    if (action === 'cancel') {
      this.charSelect.locked[1] = false;
      this.charSelect.activePlayer = 1;
      this.openScreen('charSelect');
      return;
    }
    if (action !== 'confirm') return;
    const stage = this.selectableStages[this.stageCursor];
    if (!stage) return;
    const mode = this.charSelect.mode;
    const p1 = cloneSelection(this.charSelect.selections[0]);
    const p2 = cloneSelection(this.charSelect.selections[1]);
    if (mode === 'training') {
      await this.startTraining(p1, p2, stage);
    } else if (mode === 'pvp' || mode === 'cpu' || mode === 'cvc') {
      await this.startVersusMatch(mode, p1, p2, stage);
    }
  }

          async handleReplaySelectAction(action             )                {
    const rows = this.replayRows();
    if (action === 'up' || action === 'down') {
      this.replayCursor = this.moveWrapped(this.replayCursor, action === 'up' ? -1 : 1, rows.length);
      return;
    }
    if (action === 'cancel') {
      this.openScreen(this.previousScreen === 'replaySelect' ? 'versusMenu' : this.previousScreen);
      return;
    }
    if (action !== 'confirm') return;
    const row = rows[this.replayCursor];
    if (!row || row.id === 'RETURN') {
      this.openScreen('versusMenu');
      return;
    }
    await this.startReplay(Number(row.id));
  }

  rulesForOptions(mode            )             {
    return {
      tickRate: FIGHT_TICK_RATE,
      roundSeconds: finiteRoundSeconds(this.options),
      roundsToWin: mode === 'arcade' ? this.options.winCount : this.options.winCountVs,
      introTicks: 60,
      koTicks: 45,
      roundEndTicks: 90,
      resetMeterOnRound: false,
    };
  }

          async buildBattle(
    mode            ,
    p1Selection                    ,
    p2Selection                    ,
    stage            ,
    rules            ,
    options   
                         
                                  
                                         
                                   
                                         
                                           
                                     
      = {},
  )                         {
    if (!this.fightConfig) {
      throw new Error('fight configuration is required to start a battle');
    }
    const p1 = await this.resolveParticipant(p1Selection);
    const p2 = await this.resolveParticipant(p2Selection, options.allowNonselectableP2 === true);
    const seed = ++this.matchCounter;
    const header = options.header ?? makeReplayHeader(mode, p1, p2, stage, rules, seed);
    const recorder = options.recorder === false ? null : new ReplayRecorder(header);
    const simulation = new FightSimulation({
      p1: {
        character: p1.compiled,
        styleIndex: p1.selection.styleIndex,
        name: p1.character.displayName,
      },
      p2: {
        character: p2.compiled,
        styleIndex: p2.selection.styleIndex,
        name: p2.character.displayName,
      },
      config: this.fightConfig,
      rules,
      stage: { ...DEFAULT_STAGE_BOUNDS },
    });
    const runtime                = {
      mode,
      p1,
      p2,
      stage,
      simulation,
      recorder,
      replayPlayer: options.replayPlayer ?? null,
      replay: options.replay ?? null,
      rules: {
        tickRate: rules.tickRate,
        roundSeconds: rules.roundSeconds,
        roundsToWin: rules.roundsToWin,
        introTicks: rules.introTicks,
        koTicks: rules.koTicks,
        roundEndTicks: rules.roundEndTicks,
        resetMeterOnRound: rules.resetMeterOnRound,
      },
      header,
      paused: false,
      debug: false,
      training: options.training ? { ...options.training } : null,
      arcadeVariant: options.arcadeVariant ?? null,
      ticksPlayed: 0,
      damageTakenP1: 0,
      perfectRounds: 0,
    };
    this.battle = runtime;
    this.result = null;
    this.storyPlayer = null;
    this.storyContext = null;
    this.pause = { cursor: 0, rows: [], commandList: [], commandCursor: 0 };
    this.inputs = [makeInput(), makeInput()];
    this.openScreen('battle', false);
    this.transitions.startFade('black', 1, 0, 12, 'in');
    if (mode === 'training') {
      runtime.training = { ...this.trainingSettings };
      this.applyTrainingSettings();
    }
    return runtime;
  }

  async startVersusMatch(
    kind                       ,
    p1Selection                    ,
    p2Selection                    ,
    stage            ,
  )                         {
    const rules = this.rulesForOptions(kind);
    return this.buildBattle(kind, p1Selection, p2Selection, stage, rules, {
      recorder: true,
    });
  }

  async startTraining(
    p1Selection                    ,
    p2Selection                    ,
    stage            ,
  )                         {
    const rules             = {
      tickRate: FIGHT_TICK_RATE,
      roundSeconds: 9999,
      roundsToWin: 1,
      introTicks: 30,
      koTicks: 30,
      roundEndTicks: 30,
      resetMeterOnRound: true,
    };
    const runtime = await this.buildBattle('training', p1Selection, p2Selection, stage, rules, {
      recorder: false,
      training: this.trainingSettings,
    });
    runtime.training = this.trainingSettings;
    this.applyTrainingSettings();
    return runtime;
  }

  async startReplay(slot        )                         {
    const replay = this.recordsStore.loadReplay(slot);
    if (!replay) {
      throw new Error(`replay slot ${slot} is empty`);
    }
    const p1Character = this.characters.find((entry) => entry.key === replay.header.p1Character)
      ?? this.selectableCharacters[0];
    const p2Character = this.characters.find((entry) => entry.key === replay.header.p2Character)
      ?? this.selectableCharacters[0];
    if (!p1Character || !p2Character) {
      throw new Error('replay references unavailable characters');
    }
    const stage = findStageEntry(this.stages, replay.header.stage) ?? this.selectableStages[0];
    if (!stage) {
      throw new Error('replay references an unavailable stage');
    }
    const p1Selection                     = {
      characterNo: p1Character.slot,
      styleIndex: replay.header.p1Style,
      paletteIndex: 0,
    };
    const p2Selection                     = {
      characterNo: p2Character.slot,
      styleIndex: replay.header.p2Style,
      paletteIndex: 0,
    };
    const rules             = {
      tickRate: replay.header.tickRate,
      roundSeconds: replay.header.roundSeconds,
      roundsToWin: replay.header.roundsToWin,
      introTicks: 60,
      koTicks: 45,
      roundEndTicks: 90,
      resetMeterOnRound: false,
    };
    const runtime = await this.buildBattle('replay', p1Selection, p2Selection, stage, rules, {
      recorder: false,
      replay,
      replayPlayer: new ReplayPlayer(replay),
      header: replay.header,
    });
    return runtime;
  }

  async rematchCurrentSetup()                                {
    const setup = this.result;
    if (!setup) return null;
    if (setup.mode === 'arcade') {
      const plan = this.arcade?.session.current ?? null;
      if (!plan) return null;
      return this.buildArcadeBattle(plan);
    }
    if (setup.mode === 'replay') return null;
    if (!setup.stage) return null;
    const p1 = cloneSelection(setup.p1.selection);
    const p2 = cloneSelection(setup.p2.selection);
    const stage = setup.stage;
    if (setup.mode === 'training') {
      return this.startTraining(p1, p2, stage);
    }
    return this.startVersusMatch(setup.mode, p1, p2, stage);
  }

  applyTrainingSettings()       {
    if (!this.battle || this.battle.mode !== 'training') return;
    const settings = this.trainingSettings;
    this.battle.training = { ...settings };
    const p1 = this.battle.simulation.fighters[0];
    const p2 = this.battle.simulation.fighters[1];
    const lifeRatios = [1, 0.75, 0.5, 0.25, null];
    const lifeRatio = lifeRatios[settings.playerLife];
    if (lifeRatio !== null && lifeRatio !== undefined) {
      p1.hp = Math.max(1, Math.round(p1.maxHp * lifeRatio));
      p1.redHp = p1.hp;
    }
    if (settings.magicCircuit === 1) p1.meter = p1.style.magicCircuitMax;
    else if (settings.magicCircuit === 2) p1.meter = Math.max(0, p1.style.magicCircuitMax - 1000);
    else if (settings.magicCircuit === 3) p1.meter = p1.style.magicCircuitMax;
    const guardRatios = [1, 0.75, 0.5, 0.25, 0];
    const guardRatio = guardRatios[settings.guardGauge];
    if (guardRatio !== undefined) {
      p2.guardGauge = p2.style.ggMaxVal * guardRatio;
    }
    const qualityRatios = [2, 1.5, 1, 0.75, 0];
    const qualityRatio = qualityRatios[settings.guardQuality];
    if (qualityRatio !== undefined) {
      p2.guardQuality = qualityRatio;
    }
  }

  saveCurrentReplay(slot         )                         {
    const replay = this.result?.replay ?? this.battle?.replay ?? null;
    if (!replay) return null;
    if (!this.result && !this.battle) return null;
    const targetSlot = slot ?? this.recordsStore.nextFreeReplaySlot();
    const p1Name = this.result?.p1.character.displayName ?? this.battle?.p1.character.displayName ?? 'P1';
    const p2Name = this.result?.p2.character.displayName ?? this.battle?.p2.character.displayName ?? 'P2';
    const saved = this.recordsStore.saveReplay(
      targetSlot,
      `${p1Name} vs ${p2Name}`,
      replay,
      this.now(),
    );
    if (this.result) {
      this.result.savedSlot = saved.slot;
    }
    this.message = `REPLAY SAVED TO SLOT ${saved.slot}`;
    return saved;
  }

  endBattle()       {
    this.battle = null;
    this.inputs = [makeInput(), makeInput()];
    this.pause = { cursor: 0, rows: [], commandList: [], commandCursor: 0 };
  }

          cpuInput(simulation                 , index        )             {
    const self = simulation.fighters[index] ;
    const opponent = simulation.fighters[index === 0 ? 1 : 0] ;
    const deltaX = opponent.x - self.x;
    const distance = Math.abs(deltaX);
    let direction = 5;
    if (distance > 82 * 128) {
      direction = deltaX > 0 ? 6 : 4;
    } else if (distance < 40 * 128) {
      direction = deltaX > 0 ? 4 : 6;
    } else if (opponent.y > self.y + 45 * 128) {
      direction = 8;
    } else if (simulation.tick % 47 === (index === 0 ? 13 : 31)) {
      direction = 2;
    }
    let buttons = 0;
    const targetStunned = opponent.stun > 0 || opponent.currentKind === 'hit';
    const selfBusy = self.stun > 0 || self.currentKind === 'hit' || self.currentKind === 'attack';
    if (!targetStunned && !selfBusy && distance <= 84 * 128) {
      const cycle = (simulation.tick + index * 11) % 41;
      if (cycle === 4 || cycle === 17) {
        buttons |= INPUT_BUTTON.A;
      } else if (cycle === 29) {
        buttons |= INPUT_BUTTON.B;
      }
      if (simulation.tick % 113 === (index === 0 ? 17 : 53)) {
        buttons |= INPUT_BUTTON.C;
      }
    }
    if (!targetStunned && simulation.tick % 173 === (index === 0 ? 41 : 79)) {
      buttons |= INPUT_BUTTON.D;
    }
    if (buttons !== 0) direction = 5;
    return makeInput(direction, buttons);
  }

          trainingEnemyInput(simulation                 )             {
    const settings = this.battle?.training ?? this.trainingSettings;
    switch (settings.enemyStatus) {
      case 1:
        return makeInput(simulation.tick % 90 < 42 ? 8 : 5);
      case 2:
        return makeInput(2);
      case 3:
        return this.cpuInput(simulation, 1);
      case 4:
        return this.inputs[1];
      case 5:
        return makeInput(5, simulation.tick % 43 === 7 ? INPUT_BUTTON.A : 0);
      default:
        return makeInput();
    }
  }

          async loadStoryScript(candidates                   )                                    {
    if (!this.storyProvider) return null;
    for (const candidate of candidates) {
      const script = await this.storyProvider.loadStoryScript(candidate);
      if (script) return script;
    }
    return null;
  }

          async loadWinQuote(
    character                ,
    opponentSlot        ,
    fixedCpu         ,
  )                           {
    if (!this.storyProvider) return null;
    for (const key of arcadeWinQuoteCandidates(character)) {
      const file = await this.storyProvider.loadWinQuotes(key);
      if (file) {
        const quote = selectWinQuote(file, opponentSlot, fixedCpu);
        if (quote) return quote;
      }
    }
    return null;
  }

          enterStory(script                   , context              )       {
    const player = new StoryPlayer(script);
    this.storyPlayer = player;
    this.storyContext = context;
    player.start();
    this.openScreen('story');
    this.transitions.startFade('black', 1, 0, 12, 'in');
  }

  async startArcade(
    selection                    ,
    variant                = 'arcade',
  )                {
    const character = findCharacterEntry(this.characters, selection.characterNo);
    if (!character || !character.selectable) {
      throw new Error(`character slot ${selection.characterNo} is not available for arcade`);
    }
    if (!this.storyProvider) {
      throw new Error('story content provider is required for arcade mode');
    }
    let tableKey = arcadeTableKey(character, variant);
    let tables = await this.storyProvider.loadStoryTable(tableKey);
    if (!tables && variant === 'arcade') {
      tableKey = 'common';
      tables = await this.storyProvider.loadStoryTable(tableKey);
    }
    if (!tables) {
      throw new Error(`arcade table ${tableKey} was not found`);
    }
    const session = new ArcadeSession({ tables, rng: this.rng });
    this.arcade = {
      session,
      variant,
      character,
      selection: cloneSelection(selection),
      totalTicks: 0,
      wins: 0,
      continues: 0,
      perfectRounds: 0,
      preScriptShownFor: -1,
      completed: false,
    };
    this.result = null;
    this.battle = null;
    const startScript = await this.loadStoryScript(arcadeStartScriptCandidates(character.key, variant));
    if (startScript) {
      this.enterStory(startScript, { kind: 'arcadeStart', scriptKey: `${character.key}_start`, plan: null });
      return;
    }
    await this.startArcadeBattle();
  }

  async startArcadeBattle()                                {
    const arcade = this.arcade;
    if (!arcade) return null;
    const plan = arcade.session.current;
    if (!plan) {
      await this.startArcadeEnding();
      return null;
    }
    if (arcade.preScriptShownFor !== plan.index) {
      const candidates = arcadeStageScriptCandidates(arcade.character.key, plan, arcade.variant);
      const script = await this.loadStoryScript(candidates);
      if (script) {
        arcade.preScriptShownFor = plan.index;
        this.enterStory(script, {
          kind: 'arcadeStage',
          scriptKey: candidates[0] ?? '',
          plan,
        });
        return null;
      }
      arcade.preScriptShownFor = plan.index;
    }
    return this.buildArcadeBattle(plan);
  }

          async buildArcadeBattle(plan                  )                                {
    const arcade = this.arcade;
    if (!arcade) return null;
    const opponent = findCharacterEntry(this.characters, plan.opponentNo);
    if (!opponent || opponent.assetStatus === 'missing' || !opponent.cg || !opponent.ha6) {
      this.message = `SKIPPING UNAVAILABLE STAGE OPPONENT ${plan.opponentNo}`;
      arcade.session.advance();
      if (arcade.session.complete) {
        await this.startArcadeEnding();
        return null;
      }
      return this.startArcadeBattle();
    }
    const stage = this.stageForId(plan.backgroundNo) ?? this.selectableStages[0];
    if (!stage) {
      throw new Error(`arcade stage ${plan.backgroundNo} was not found`);
    }
    const opponentSelection = this.defaultSelection(opponent.slot);
    const rules = this.rulesForOptions('arcade');
    const runtime = await this.buildBattle(
      'arcade',
      arcade.selection,
      opponentSelection,
      stage,
      rules,
      {
        recorder: true,
        arcadeVariant: arcade.variant,
        allowNonselectableP2: true,
      },
    );
    if (plan.infiniteGauge) {
      runtime.simulation.fighters[0].meter = runtime.simulation.fighters[0].style.magicCircuitMax;
    }
    return runtime;
  }

          async startArcadeEnding()                {
    const arcade = this.arcade;
    if (!arcade) return;
    const candidates = arcadeEndingScriptCandidates(arcade.character.key, arcade.variant);
    const script = await this.loadStoryScript(candidates);
    if (script) {
      this.enterStory(script, {
        kind: 'arcadeEnding',
        scriptKey: candidates[0] ?? '',
        plan: null,
      });
      return;
    }
    await this.enterCredits();
  }

          async finishStory()                {
    const context = this.storyContext;
    this.storyPlayer = null;
    this.storyContext = null;
    if (!context) return;
    if (context.kind === 'arcadeStart') {
      await this.startArcadeBattle();
    } else if (context.kind === 'arcadeStage') {
      if (context.plan) await this.buildArcadeBattle(context.plan);
      else await this.startArcadeBattle();
    } else if (context.kind === 'arcadeEnding') {
      await this.enterCredits();
    } else if (context.kind === 'credits') {
      await this.finishCredits();
    }
  }

  async skipStory()                {
    if (!this.storyPlayer) return;
    let guard = 0;
    while (this.storyPlayer && !this.storyPlayer.ended && guard < 100000) {
      if (this.storyPlayer.waitingForAdvance) {
        this.storyPlayer.advance();
      } else {
        this.storyPlayer.update(1000);
      }
      guard += 1;
    }
    if (this.storyPlayer?.ended) {
      await this.finishStory();
    }
  }

          async enterCredits()                {
    let staffRoll                   = null;
    if (this.storyProvider?.loadStaffRoll) {
      try {
        staffRoll = await this.storyProvider.loadStaffRoll();
      } catch {
        staffRoll = null;
      }
    }
    const duration = staffRoll ? Math.max(240, staffRoll.entries.length * 42) : 360;
    this.credits = { tick: 0, duration, staffRoll };
    this.openScreen('credits', false);
    this.transitions.startFade('white', 1, 0, 30, 'in');
    this.audio?.stopBgm(45);
  }

          async finishCredits()                {
    if (!this.credits) return;
    this.credits = null;
    const arcade = this.arcade;
    this.arcade = null;
    this.battle = null;
    this.result = null;
    if (arcade) {
      this.recordsStore.addRanking({
        name: arcade.character.displayName,
        characterSlot: arcade.character.slot,
        characterKey: arcade.character.key,
        characterName: arcade.character.displayName,
        difficulty: this.options.difficulty,
        wins: arcade.wins,
        totalTicks: arcade.totalTicks,
        stageCount: arcade.session.battles.length,
        perfectRounds: arcade.perfectRounds,
        continues: arcade.continues,
        completedAt: this.now(),
      });
      this.openRanking();
      this.message = 'ARCADE CLEAR - RANKING UPDATED';
    } else {
      this.openScreen('mainMenu');
    }
  }

          buildResultActions(runtime               , playerWon         , hasReplay         )                 {
    if (runtime.mode === 'arcade') {
      if (playerWon) {
        const finalStage = (this.arcade?.session.cursor ?? 0) + 1 >= (this.arcade?.session.battles.length ?? 1);
        return [
          {
            id: 'next',
            label: finalStage ? 'ENDING' : 'NEXT BATTLE',
            description: finalStage ? 'View the ending.' : 'Advance to the next opponent.',
            enabled: true,
          },
          {
            id: 'saveReplay',
            label: 'SAVE REPLAY',
            description: 'Save this match replay.',
            enabled: hasReplay,
          },
          {
            id: 'returnTitle',
            label: 'RETURN TO TITLE',
            description: 'Return to main menu.',
            enabled: true,
          },
        ];
      }
      return [
        { id: 'retry', label: 'CONTINUE', description: 'Retry this battle.', enabled: true },
        { id: 'saveReplay', label: 'SAVE REPLAY', description: 'Save this match replay.', enabled: hasReplay },
        { id: 'returnTitle', label: 'RETURN TO TITLE', description: 'Return to main menu.', enabled: true },
      ];
    }
    if (runtime.mode === 'replay') {
      return [
        { id: 'replayFileSelect', label: 'REPLAY FILE SELECT', description: 'Return to replay selection.', enabled: true },
        { id: 'returnTitle', label: 'RETURN TO TITLE', description: 'Return to main menu.', enabled: true },
      ];
    }
    return [
      { id: 'onceAgain', label: 'ONCE AGAIN', description: 'Fight once again.', enabled: true },
      { id: 'saveReplay', label: 'SAVE REPLAY', description: 'Save this match replay.', enabled: hasReplay },
      { id: 'characterSelect', label: 'CHARACTER SELECT', description: 'Return to character selection.', enabled: true },
      { id: 'returnTitle', label: 'RETURN TO TITLE', description: 'Return to main menu.', enabled: true },
    ];
  }

          async finishBattle(runtime               , snapshot                         )                {
    let replay = runtime.replay;
    if (runtime.recorder) {
      try {
        replay = runtime.recorder.finish();
      } catch {
        replay = runtime.replay;
      }
    }
    runtime.replay = replay;
    runtime.paused = true;
    let savedSlot                = null;
    if (this.options.replaySave === 1 && replay && runtime.mode !== 'replay') {
      try {
        const slot = this.recordsStore.nextFreeReplaySlot();
        this.recordsStore.saveReplay(
          slot,
          `${runtime.p1.character.displayName} vs ${runtime.p2.character.displayName}`,
          replay,
          this.now(),
        );
        savedSlot = slot;
      } catch {
        savedSlot = null;
      }
    }
    const playerWon = snapshot.matchWinner === 0;
    const arcade = this.arcade;
    if (runtime.mode === 'arcade' && arcade && playerWon) {
      arcade.wins += 1;
      arcade.perfectRounds += runtime.perfectRounds;
    }
    let winQuote                  = null;
    if (!snapshot.matchDraw && snapshot.matchWinner !== null && runtime.mode !== 'replay') {
      if (snapshot.matchWinner === 0) {
        const fixedCpu = runtime.mode === 'arcade'
          && (arcade?.session.current?.scriptFlag ?? -1) >= 0;
        winQuote = await this.loadWinQuote(runtime.p1.character, runtime.p2.character.slot, fixedCpu);
      } else if (runtime.mode !== 'arcade') {
        winQuote = await this.loadWinQuote(runtime.p2.character, runtime.p1.character.slot, false);
      }
    }
    this.result = {
      mode: runtime.mode,
      p1: runtime.p1,
      p2: runtime.p2,
      stage: runtime.stage,
      matchWinner: snapshot.matchWinner,
      matchDraw: snapshot.matchDraw,
      wins: [snapshot.wins[0], snapshot.wins[1]],
      replay,
      header: runtime.header,
      winQuote,
      cursor: 0,
      actions: this.buildResultActions(runtime, playerWon, replay !== null),
      savedSlot,
      arcadeWin: runtime.mode === 'arcade' && playerWon,
      arcadeVariant: runtime.arcadeVariant,
      fixedCpu: runtime.mode === 'arcade' && (arcade?.session.current?.scriptFlag ?? -1) >= 0,
    };
    this.openScreen('result');
  }

  async update(ticks = 1)                                   {
    if (!Number.isFinite(ticks) || ticks < 0) {
      throw new RangeError(`invalid shell advance: ${ticks}`);
    }
    const stepTicks = Math.floor(ticks);
    this.transitions.update(stepTicks);
    if (this.screen === 'story' && this.storyPlayer) {
      if (stepTicks > 0) {
        this.storyPlayer.update(stepTicks);
        if (this.storyPlayer.ended) {
          await this.finishStory();
        }
      }
      return this.snapshot();
    }
    if (this.screen === 'credits' && this.credits) {
      this.credits.tick += stepTicks;
      if (this.credits.tick >= this.credits.duration) {
        await this.finishCredits();
      }
      return this.snapshot();
    }
    if (this.screen !== 'battle' || !this.battle || this.battle.paused) {
      return this.snapshot();
    }
    for (let i = 0; i < stepTicks; i += 1) {
      const runtime = this.battle;
      if (!runtime || this.screen !== 'battle') break;
      const simulation = runtime.simulation;
      const nextTick = simulation.tick + 1;
      let p1Input            ;
      let p2Input            ;
      if (runtime.mode === 'replay') {
        const inputs = runtime.replayPlayer?.inputAt(nextTick) ?? [makeInput(), makeInput()];
        p1Input = inputs[0];
        p2Input = inputs[1];
      } else if (runtime.mode === 'pvp') {
        p1Input = this.inputs[0];
        p2Input = this.inputs[1];
      } else if (runtime.mode === 'cpu' || runtime.mode === 'arcade') {
        p1Input = this.inputs[0];
        p2Input = this.cpuInput(simulation, 1);
      } else if (runtime.mode === 'cvc') {
        p1Input = this.cpuInput(simulation, 0);
        p2Input = this.cpuInput(simulation, 1);
      } else {
        p1Input = this.inputs[0];
        p2Input = this.trainingEnemyInput(simulation);
      }
      const beforeHp = simulation.fighters[0] .hp;
      const beforeWins0 = simulation.wins[0];
      const snapshot = simulation.step([p1Input, p2Input]);
      runtime.recorder?.record(nextTick, p1Input, p2Input);
      runtime.ticksPlayed += 1;
      if (this.arcade) this.arcade.totalTicks += 1;
      if (runtime.mode !== 'training') {
        runtime.damageTakenP1 += Math.max(0, beforeHp - snapshot.fighters[0].hp);
      }
      if (snapshot.wins[0] > beforeWins0 && snapshot.fighters[0].hp === snapshot.fighters[0].maxHp) {
        runtime.perfectRounds += 1;
      }
      if (runtime.mode === 'training') {
        if (snapshot.phase === 'matchEnd') {
          simulation.resetMatch();
          this.applyTrainingSettings();
        } else if (this.trainingSettings.playerLife === 0) {
          simulation.fighters[0] .hp = simulation.fighters[0] .maxHp;
          simulation.fighters[0] .redHp = simulation.fighters[0] .maxHp;
        }
        continue;
      }
      if (snapshot.phase === 'matchEnd') {
        await this.finishBattle(runtime, snapshot);
        break;
      }
    }
    return this.snapshot();
  }

  snapshot()                          {
    const battle = this.battle;
    return {
      screen: this.screen,
      previousScreen: this.previousScreen,
      message: this.message,
      mainCursor: this.mainCursor,
      versusCursor: this.versusCursor,
      optionsCursor: this.optionsCursor,
      keyConfigCursor: { ...this.keyConfigCursor },
      trainingCursor: this.trainingCursor,
      rankingCursor: this.rankingCursor,
      replayCursor: this.replayCursor,
      stageCursor: this.stageCursor,
      charSelect: {
        mode: this.charSelect.mode,
        activePlayer: this.charSelect.activePlayer,
        locked: [...this.charSelect.locked],
        cursor: [...this.charSelect.cursor],
        selections: [cloneSelection(this.charSelect.selections[0]), cloneSelection(this.charSelect.selections[1])],
        paletteIndex: this.charSelect.paletteIndex,
      },
      options: this.optionsStore.document(),
      arcade: this.arcade
        ? {
          variant: this.arcade.variant,
          character: this.arcade.character.key,
          progress: this.arcade.session.progress,
          complete: this.arcade.session.complete,
          wins: this.arcade.wins,
          totalTicks: this.arcade.totalTicks,
        }
        : null,
      battle: battle
        ? {
          mode: battle.mode,
          p1: {
            character: battle.p1.character.key,
            displayName: battle.p1.character.displayName,
            selection: cloneSelection(battle.p1.selection),
            styleLabel: battle.p1.styleLabel,
          },
          p2: {
            character: battle.p2.character.key,
            displayName: battle.p2.character.displayName,
            selection: cloneSelection(battle.p2.selection),
            styleLabel: battle.p2.styleLabel,
          },
          stage: battle.stage.key,
          stageId: battle.stage.id,
          simulation: battle.simulation.snapshot(),
          paused: battle.paused,
          debug: battle.debug,
          ticksPlayed: battle.ticksPlayed,
          training: battle.training ? { ...battle.training } : null,
          arcadeVariant: battle.arcadeVariant,
        }
        : null,
      story: this.storyPlayer
        ? {
          state: this.storyPlayer.snapshot(),
          context: this.storyContext ? { ...this.storyContext } : null,
        }
        : null,
      result: this.result
        ? {
          mode: this.result.mode,
          matchWinner: this.result.matchWinner,
          matchDraw: this.result.matchDraw,
          wins: [...this.result.wins],
          cursor: this.result.cursor,
          actions: this.result.actions.map((action) => ({ ...action })),
          savedSlot: this.result.savedSlot,
          winQuote: this.result.winQuote ? { ...this.result.winQuote } : null,
        }
        : null,
      credits: this.credits ? { tick: this.credits.tick, duration: this.credits.duration } : null,
      transition: this.transitions.snapshot(),
      mainRows: this.mainMenuRows,
      versusRows: this.versusMenuRows,
      optionRows: this.optionRows(),
      charRows: this.characterSelectRows(),
      stageRows: this.stageSelectRows(),
      keyConfigRows: this.keyConfigRows(),
      trainingRows: this.trainingRows(),
      rankingRows: this.rankingRows(),
      replayRows: this.replayRows(),
      resultRows: this.resultRows(),
      pauseRows: this.pause.rows.map((row) => ({ ...row })),
    };
  }
}
