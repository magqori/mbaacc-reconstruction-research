import { decodeCp932 } from './encoding.js';
                                             

export const FIGHT_TICK_RATE = 60;
export const FIGHT_POSITION_SCALE = 128;
export const FIGHT_MAX_HP = 0x2c88;
export const FIGHT_DEFAULT_ROUND_SECONDS = 99;
export const FIGHT_DEFAULT_ROUNDS_TO_WIN = 2;
export const FIGHT_DEFAULT_STAGE_LEFT = -0x16d00 / 2;
export const FIGHT_DEFAULT_STAGE_RIGHT = 0x16d00 / 2;
export const FIGHT_GROUND_Y = 0;

                                    
                     
                        
                            
                            
                            
                           
                         
                          
                       
                          
                   
 

                                  
                
                    
                          
                       
                      
                
                      
                 
                
    
                 
                      
                 
                
    
                    
                       
                          
                     
                      
                     
                      
                    
                     
                 
                  
                   
                
    
                         
                     
                   
                    
                        
                    
                       
                       
                   
                       
                    
              
                   
                
                   
    
             
                   
                
                   
    
 

                                  
             
            
            
               
               
 

export const HIT_REACTION_FLAG = Object.freeze({
  wallRebound: 1 << 0,
  wallExplosion: 1 << 1,
  landingSmoke: 1 << 2,
  disableOverlap: 1 << 3,
  landingReboundEnd: 1 << 4,
});

                                   
                 
                 
                   
               
                  
                     
                
 

                              
             
               
                   
                    
                   
                      
                  
                              
 

                              
                            
                            
                                                 
                                         
                    
                      
                   
                 
    
 

                                       
               
               
               
               
               
                 
                 
               
 

                                       

export function postureIndexFromAirState(airState        )                 {
  if (airState === 1) {
    return 1;
  }
  if (airState === 2) {
    return 2;
  }
  return 0;
}

export function canAttackPosture(
  attack                                    ,
  posture                ,
)          {
  const mask = attack.atgd & 7;
  if (mask === 0) {
    return true;
  }
  return (mask & (1 << posture)) !== 0;
}

export function selectHitReactionId(
  attack                                             ,
  posture                ,
  guarding         ,
)         {
  const table = guarding ? attack.atgv : attack.athv;
  if (!Array.isArray(table) || table.length === 0) {
    return 0;
  }
  const index = Math.min(posture, table.length - 1);
  const value = Number(table[index]);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

export function resolveHitReaction(
  config             ,
  reactionId        ,
)              {
  return config.hitReactions.get(reactionId) ?? config.hitReactions.get(0) ?? {
    id: 0,
    name: 'default',
    vecCount: 1,
    ukemiTime: 0,
    priority: 10,
    priorityAni: 0,
    koCheck: 1,
    entries: [{
      vecNum: 0,
      hitAni: 900,
      guardAni: 17,
      time: 14,
      vecTime: 14,
      flagDigits: 0,
      flags: 0,
    }],
  };
}

export function selectReactionEntry(
  reaction             ,
  index = 0,
)                   {
  if (reaction.entries.length === 0) {
    return {
      vecNum: 0,
      hitAni: 900,
      guardAni: 17,
      time: 14,
      vecTime: 14,
      flagDigits: 0,
      flags: 0,
    };
  }
  const bounded = Math.max(0, Math.min(index, reaction.entries.length - 1));
  return reaction.entries[bounded] ;
}

export function resolveHitstopFrames(
  config             ,
  attack                                                               ,
  comboHits = 0,
)         {
  let frames = config.hitstop[attack.atsp] ?? config.hitstop[0] ?? 7;
  if (attack.atsn !== 0) {
    frames = attack.atsn;
  }
  if ((attack.atf1 & 0x10000) !== 0 && comboHits < 1 && attack.atgn !== 0) {
    frames = attack.atgn;
  }
  return Math.max(0, Math.min(120, Math.round(frames)));
}

const TYPE_SECTION_ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const DEFAULT_SYSTEM                    = {
  floatLimit: 0.008,
  floatLimitHit: 0,
  ukemiTimeStartVal: 0.072,
  ukemiTimeMinusVal: 19,
  ukemiTimeLimitVal: 4,
  mcPlusHoseiStart: 0.16,
  mcPlusHoseiMax: 40,
  mcChargeCntPlus: 100,
  mcChargePlus: 50,
  mcChargePlusMax: 999,
  values: Array.from({ length: 100 }, () => 0),
};

function defaultMoonStyle(index        )                  {
  return {
    index,
    sparkType: 0,
    magicCircuitMax: 30000,
    circuitSpark: 0,
    reverseBeat: 0,
    attackRatio: {
      bloodHeat: 1,
      heat: 1,
      max: 1,
    },
    defenceRatio: {
      bloodHeat: 1,
      heat: 1,
      max: 1,
    },
    mcPlusVal: 1,
    mcGuardPlus: true,
    bloodHeatHpPlus: 20,
    heatHpPlus: 12,
    vsDamageVal: 1,
    isExGuard: true,
    isExReduce: false,
    isReduce: true,
    shieldType: 0,
    exShieldTime: {
      stand: 4,
      crouch: 4,
      air: 6,
    },
    shieldKeepTime: 60,
    shieldCost: 20,
    ggMaxVal: 10000,
    ggHealVal: 2.5,
    ggHealPlusVal: 0.02,
    ggStopVal: 420,
    ggRecoverVal: 180,
    ggCorrectVal: 1,
    gqMaxVal: 2,
    gqRecoverVal: 0.002,
    gqStopVal: 30,
    damageVal: {
      ground: 1,
      air: 0.88,
      crouch: 1.08,
    },
    guardVal: {
      ground: 1,
      air: 2,
      crouch: 1.5,
    },
  };
}

                      
               
                              
 

function decodeFightText(input           )         {
  if (typeof input === 'string') {
    return input;
  }
  return decodeCp932(input);
}

function stripIniComment(line        )         {
  const index = line.indexOf('//');
  return index >= 0 ? line.slice(0, index) : line;
}

export function parseIniSections(input           )               {
  const text = decodeFightText(input);
  const sections               = [];
  let current                    = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = stripIniComment(rawLine).trim();
    if (line.length === 0) {
      continue;
    }
    if (line.startsWith('[') && line.endsWith(']')) {
      current = {
        name: line.slice(1, -1).trim(),
        values: new Map(),
      };
      sections.push(current);
      continue;
    }
    const equals = line.indexOf('=');
    if (equals < 0 || !current) {
      continue;
    }
    const key = line.slice(0, equals).trim();
    const value = line.slice(equals + 1).trim();
    current.values.set(key, value);
  }
  return sections;
}

function parseFloatValue(
  values                     ,
  key        ,
  fallback        ,
)         {
  const raw = values.get(key);
  if (raw === undefined) {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseIntValue(
  values                     ,
  key        ,
  fallback        ,
)         {
  const raw = values.get(key);
  if (raw === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseBoolValue(
  values                     ,
  key        ,
  fallback         ,
)          {
  return parseIntValue(values, key, fallback ? 1 : 0) !== 0;
}

function parseMoonStyle(
  section            ,
  index        ,
)                  {
  const values = section.values;
  const defaults = defaultMoonStyle(index);
  return {
    index,
    sparkType: parseIntValue(values, 'SparkType', defaults.sparkType),
    magicCircuitMax: parseIntValue(values, 'MagicCircuitMax', defaults.magicCircuitMax),
    circuitSpark: parseIntValue(values, 'CircuitSpark', defaults.circuitSpark),
    reverseBeat: parseIntValue(values, 'ReverseBeat', defaults.reverseBeat),
    attackRatio: {
      bloodHeat: parseFloatValue(values, 'AttackRatio_BloodHeat', defaults.attackRatio.bloodHeat),
      heat: parseFloatValue(values, 'AttackRatio_Heat', defaults.attackRatio.heat),
      max: parseFloatValue(values, 'AttackRatio_Max', defaults.attackRatio.max),
    },
    defenceRatio: {
      bloodHeat: parseFloatValue(values, 'DefenceRatio_BloodHeat', defaults.defenceRatio.bloodHeat),
      heat: parseFloatValue(values, 'DefenceRatio_Heat', defaults.defenceRatio.heat),
      max: parseFloatValue(values, 'DefenceRatio_Max', defaults.defenceRatio.max),
    },
    mcPlusVal: parseFloatValue(values, 'MC_PlusVal', defaults.mcPlusVal),
    mcGuardPlus: parseBoolValue(values, 'MC_GuardPlus', defaults.mcGuardPlus),
    bloodHeatHpPlus: parseIntValue(values, 'BloodHeat_HpPlus', defaults.bloodHeatHpPlus),
    heatHpPlus: parseIntValue(values, 'Heat_HpPlus', defaults.heatHpPlus),
    vsDamageVal: parseFloatValue(values, 'VSDamageVal', defaults.vsDamageVal),
    isExGuard: parseBoolValue(values, 'IsExGuard', defaults.isExGuard),
    isExReduce: parseBoolValue(values, 'IsExReduce', defaults.isExReduce),
    isReduce: parseBoolValue(values, 'IsReduce', defaults.isReduce),
    shieldType: parseIntValue(values, 'ShieldType', defaults.shieldType),
    exShieldTime: {
      stand: parseIntValue(values, 'ExShieldTime_Stand', defaults.exShieldTime.stand),
      crouch: parseIntValue(values, 'ExShieldTime_Crouch', defaults.exShieldTime.crouch),
      air: parseIntValue(values, 'ExShieldTime_Air', defaults.exShieldTime.air),
    },
    shieldKeepTime: parseIntValue(values, 'ShieldKeepTime', defaults.shieldKeepTime),
    shieldCost: parseIntValue(values, 'ShieldCost', defaults.shieldCost),
    ggMaxVal: parseFloatValue(values, 'GG_MaxVal', defaults.ggMaxVal),
    ggHealVal: parseFloatValue(values, 'GG_HealVal', defaults.ggHealVal),
    ggHealPlusVal: parseFloatValue(values, 'GG_HealPlusVal', defaults.ggHealPlusVal),
    ggStopVal: parseIntValue(values, 'GG_StopVal', defaults.ggStopVal),
    ggRecoverVal: parseIntValue(values, 'GG_RecoverVal', defaults.ggRecoverVal),
    ggCorrectVal: parseFloatValue(values, 'GG_CorrectVal', defaults.ggCorrectVal),
    gqMaxVal: parseFloatValue(values, 'GQ_MaxVal', defaults.gqMaxVal),
    gqRecoverVal: parseFloatValue(values, 'GQ_RecoverVal', defaults.gqRecoverVal),
    gqStopVal: parseIntValue(values, 'GQ_StopVal', defaults.gqStopVal),
    damageVal: {
      ground: parseFloatValue(values, 'DamageVal_Ground', defaults.damageVal.ground),
      air: parseFloatValue(values, 'DamageVal_Air', defaults.damageVal.air),
      crouch: parseFloatValue(values, 'DamageVal_Crouch', defaults.damageVal.crouch),
    },
    guardVal: {
      ground: parseFloatValue(values, 'GuardVal_Ground', defaults.guardVal.ground),
      air: parseFloatValue(values, 'GuardVal_Air', defaults.guardVal.air),
      crouch: parseFloatValue(values, 'GuardVal_Crouch', defaults.guardVal.crouch),
    },
  };
}

                                   
                            
                            
 

export function parseTypeConfig(input           )                   {
  const sections = parseIniSections(input);
  const byName = new Map(sections.map((section) => [section.name, section]));
  const systemSection = byName.get('System');
  const system                    = {
    ...DEFAULT_SYSTEM,
    values: DEFAULT_SYSTEM.values.slice(),
  };
  if (systemSection) {
    const values = systemSection.values;
    system.floatLimit = parseFloatValue(values, 'FloatLimit', system.floatLimit);
    system.floatLimitHit = parseIntValue(values, 'FloatLimitHit', system.floatLimitHit);
    system.ukemiTimeStartVal = parseFloatValue(values, 'UkemiTime_StartVal', system.ukemiTimeStartVal);
    system.ukemiTimeMinusVal = parseIntValue(values, 'UkemiTime_MinusVal', system.ukemiTimeMinusVal);
    system.ukemiTimeLimitVal = parseIntValue(values, 'UkemiTime_LimitVal', system.ukemiTimeLimitVal);
    system.mcPlusHoseiStart = parseFloatValue(values, 'MC_PlusHoseiStart', system.mcPlusHoseiStart);
    system.mcPlusHoseiMax = parseFloatValue(values, 'MC_PlusHoseiMax', system.mcPlusHoseiMax);
    system.mcChargeCntPlus = parseIntValue(values, 'MC_ChargeCntPlus', system.mcChargeCntPlus);
    system.mcChargePlus = parseIntValue(values, 'MC_ChargePlus', system.mcChargePlus);
    system.mcChargePlusMax = parseIntValue(values, 'MC_ChargePlusMax', system.mcChargePlusMax);
    for (let index = 0; index < 100; index += 1) {
      const key = `Value_${String(index).padStart(3, '0')}`;
      system.values[index] = parseIntValue(values, key, values.has(key) ? 0 : system.values[index] ?? 0);
    }
  }
  const styles                    = [];
  for (const index of TYPE_SECTION_ORDER) {
    const section = byName.get(`Type_${index}`) ?? byName.get(`Type_${String(index).padStart(2, '0')}`);
    styles.push(parseMoonStyle(section ?? { name: `Type_${index}`, values: new Map() }, index));
  }
  return { system, styles };
}

function splitNumericTokens(line        )           {
  return line.trim().split(/\s+/).filter((token) => token.length > 0);
}

function unpackReactionFlagDigits(flagDigits        )         {
  let value = Math.max(0, Math.trunc(flagDigits));
  let mask = 0;
  for (let bit = 0; bit < 8; bit += 1) {
    if (value % 10 !== 0) {
      mask |= 1 << bit;
    }
    value = Math.floor(value / 10);
  }
  return mask;
}

                                     
                                                 
                                         
                    
                      
                   
                 
    
 

export function parseVectorConfig(input           )                     {
  const text = decodeFightText(input);
  const knockbackVectors = new Map                         ();
  const hitReactions = new Map                     ();
  const hitstop           = [];
  let screenEdgeNormal = 520;
  let screenEdgeDown = 520;
  let section = 0;
  let currentReaction                     = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = stripIniComment(rawLine).trim();
    if (line.length === 0) {
      continue;
    }
    if (line.toUpperCase() === 'END') {
      section += 1;
      currentReaction = null;
      continue;
    }
    const tokens = splitNumericTokens(line);
    if (section === 0) {
      if (tokens.length < 5) {
        continue;
      }
      const id = Number.parseInt(tokens[0] , 10);
      const x = Number.parseInt(tokens[1] , 10);
      const y = Number.parseInt(tokens[2] , 10);
      const addX = Number.parseInt(tokens[3] , 10);
      const addY = Number.parseInt(tokens[4] , 10);
      if (![id, x, y, addX, addY].every(Number.isFinite)) {
        continue;
      }
      knockbackVectors.set(id, { id, x, y, addX, addY });
      continue;
    }
    if (section === 1) {
      const firstIsNumber = /^-?\d+$/.test(tokens[0] ?? '');
      const secondIsNumber = /^-?\d+$/.test(tokens[1] ?? '');
      if (tokens.length >= 7 && firstIsNumber && !secondIsNumber) {
        const id = Number.parseInt(tokens[0] , 10);
        const reaction              = {
          id,
          name: tokens[1] ,
          vecCount: Number.parseInt(tokens[2] , 10),
          ukemiTime: Number.parseInt(tokens[3] , 10),
          priority: Number.parseInt(tokens[4] , 10),
          priorityAni: Number.parseInt(tokens[5] , 10),
          koCheck: Number.parseInt(tokens[6] , 10),
          entries: [],
        };
        hitReactions.set(id, reaction);
        currentReaction = reaction;
        continue;
      }
      if (tokens.length >= 6 && currentReaction) {
        const values = tokens.slice(0, 6).map((token) => Number.parseInt(token, 10));
        if (values.some((value) => !Number.isFinite(value))) {
          continue;
        }
        const flagDigits = values[5] ;
        currentReaction.entries.push({
          vecNum: values[0] ,
          hitAni: values[1] ,
          guardAni: values[2] ,
          time: values[3] ,
          vecTime: values[4] ,
          flagDigits,
          flags: unpackReactionFlagDigits(flagDigits),
        });
      }
      continue;
    }
    if (section === 2) {
      const numbers = tokens.map((token) => Number.parseInt(token, 10));
      if (numbers.some((value) => !Number.isFinite(value))) {
        continue;
      }
      if (hitstop.length === 0) {
        hitstop.push(...numbers);
      } else {
        screenEdgeNormal = numbers[0] ?? screenEdgeNormal;
        screenEdgeDown = numbers[1] ?? screenEdgeNormal;
      }
    }
  }

  return {
    knockbackVectors,
    hitReactions,
    hitstop: hitstop.length > 0 ? hitstop : [7, 9, 11, 1, 16, 30, 4],
    screenEdgeRebound: {
      normal: screenEdgeNormal,
      down: screenEdgeDown,
    },
  };
}

export function parseFightConfig(
  typeBytes           ,
  vectorBytes           ,
)              {
  const typeConfig = parseTypeConfig(typeBytes);
  const vectorConfig = parseVectorConfig(vectorBytes);
  return {
    system: typeConfig.system,
    styles: typeConfig.styles,
    knockbackVectors: vectorConfig.knockbackVectors,
    hitReactions: vectorConfig.hitReactions,
    hitstop: vectorConfig.hitstop,
    screenEdgeRebound: vectorConfig.screenEdgeRebound,
  };
}

export function getMoonStyle(config             , index        )                  {
  const style = config.styles[index];
  if (!style) {
    throw new RangeError(`moon style ${index} is outside 0..${config.styles.length - 1}`);
  }
  return style;
}

export function describeFightConfig(config             )   
                 
                  
                    
                  
  {
  return {
    styles: config.styles.length,
    vectors: config.knockbackVectors.size,
    reactions: config.hitReactions.size,
    hitstop: config.hitstop.length,
  };
}
