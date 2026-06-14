const RUNE_TYPES = {
  FIRE: { id: 'fire', name: '火焰', color: '#FF4444', effect: 'damage', baseValue: 8 },
  WATER: { id: 'water', name: '流水', color: '#4488FF', effect: 'heal', baseValue: 6 },
  EARTH: { id: 'earth', name: '大地', color: '#AA8844', effect: 'shield', baseValue: 7 },
  WIND: { id: 'wind', name: '疾风', color: '#44DD88', effect: 'energy', baseValue: 5 },
  THUNDER: { id: 'thunder', name: '雷电', color: '#DDCC44', effect: 'damage', baseValue: 12 },
  LIGHT: { id: 'light', name: '圣光', color: '#FFFFFF', effect: 'heal', baseValue: 10 },
  DARK: { id: 'dark', name: '暗影', color: '#8844CC', effect: 'damage', baseValue: 15 }
};

const LEVELS = [
  {
    level: 1,
    name: '新手试炼',
    enemy: { name: '史莱姆', maxHp: 60, attack: 6, shield: 0 },
    runeTypes: ['fire', 'water', 'earth'],
    gridSize: { rows: 5, cols: 6 },
    playerStartEnergy: 30
  },
  {
    level: 2,
    name: '风之谷',
    enemy: { name: '风精灵', maxHp: 80, attack: 8, shield: 5 },
    runeTypes: ['fire', 'water', 'earth', 'wind'],
    gridSize: { rows: 5, cols: 7 },
    playerStartEnergy: 25
  },
  {
    level: 3,
    name: '雷鸣之地',
    enemy: { name: '雷电巨人', maxHp: 110, attack: 11, shield: 8 },
    runeTypes: ['fire', 'water', 'earth', 'wind', 'thunder'],
    gridSize: { rows: 6, cols: 7 },
    playerStartEnergy: 20
  },
  {
    level: 4,
    name: '神圣殿堂',
    enemy: { name: '光明骑士', maxHp: 140, attack: 13, shield: 12 },
    runeTypes: ['fire', 'water', 'earth', 'wind', 'thunder', 'light'],
    gridSize: { rows: 6, cols: 8 },
    playerStartEnergy: 20
  },
  {
    level: 5,
    name: '暗影深渊',
    enemy: { name: '暗黑领主', maxHp: 180, attack: 16, shield: 15 },
    runeTypes: ['fire', 'water', 'earth', 'wind', 'thunder', 'light', 'dark'],
    gridSize: { rows: 7, cols: 8 },
    playerStartEnergy: 15
  }
];

class GameEngine {
  constructor(playerName) {
    this.playerName = playerName;
    this.currentLevelIndex = 0;
    this.unlockedRunes = ['fire', 'water', 'earth'];
    this.player = {
      name: playerName,
      maxHp: 100,
      hp: 100,
      shield: 0,
      energy: 30,
      maxEnergy: 100
    };
    this.enemy = null;
    this.grid = [];
    this.gridSize = { rows: 5, cols: 6 };
    this.turn = 'player';
    this.gameStatus = 'playing';
    this.selectedRunes = [];
    this.turnCount = 0;
    this.battleLog = [];
    this.initLevel();
  }

  initLevel() {
    const level = LEVELS[this.currentLevelIndex];
    if (!level) {
      this.gameStatus = 'victory_all';
      return;
    }
    
    this.gridSize = level.gridSize;
    this.enemy = {
      ...level.enemy,
      hp: level.enemy.maxHp,
      shield: level.enemy.shield || 0
    };
    this.player.energy = level.playerStartEnergy;
    this.player.shield = 0;
    this.turn = 'player';
    this.gameStatus = 'playing';
    this.turnCount = 1;
    this.battleLog = [`⚔️ 关卡 ${level.level}: ${level.name} 开始！`];
    this.battleLog.push(`👹 对手: ${level.enemy.name} (HP: ${level.enemy.maxHp})`);
    this.generateGrid(level.runeTypes);
  }

  generateGrid(runeTypeIds) {
    this.grid = [];
    let id = 0;
    for (let row = 0; row < this.gridSize.rows; row++) {
      const rowRunes = [];
      for (let col = 0; col < this.gridSize.cols; col++) {
        const typeId = runeTypeIds[Math.floor(Math.random() * runeTypeIds.length)];
        rowRunes.push({
          id: id++,
          row,
          col,
          type: RUNE_TYPES[typeId.toUpperCase()],
          matched: false
        });
      }
      this.grid.push(rowRunes);
    }
  }

  findRuneById(id) {
    for (const row of this.grid) {
      for (const rune of row) {
        if (rune.id === id) return rune;
      }
    }
    return null;
  }

  areAdjacent(rune1, rune2) {
    const rowDiff = Math.abs(rune1.row - rune2.row);
    const colDiff = Math.abs(rune1.col - rune2.col);
    return (rowDiff <= 1 && colDiff <= 1) && !(rowDiff === 0 && colDiff === 0);
  }

  connectRunes(runeIds) {
    if (this.gameStatus !== 'playing' || this.turn !== 'player') {
      return { success: false, message: '当前不可操作', effects: [] };
    }

    if (runeIds.length < 3) {
      return { success: false, message: '至少连接3个同类型符文', effects: [] };
    }

    const runes = runeIds.map(id => this.findRuneById(id)).filter(Boolean);
    if (runes.length !== runeIds.length) {
      return { success: false, message: '无效的符文ID', effects: [] };
    }

    const firstType = runes[0].type.id;
    for (const rune of runes) {
      if (rune.type.id !== firstType) {
        return { success: false, message: '只能连接同类型符文', effects: [] };
      }
    }

    for (let i = 1; i < runes.length; i++) {
      if (!this.areAdjacent(runes[i - 1], runes[i])) {
        return { success: false, message: '符文必须相邻连接', effects: [] };
      }
    }

    for (let i = 0; i < runes.length; i++) {
      for (let j = i + 1; j < runes.length; j++) {
        if (runes[i].id === runes[j].id) {
          return { success: false, message: '不能重复选择同一个符文', effects: [] };
        }
      }
    }

    const energyCost = runes.length * 2;
    if (this.player.energy < energyCost) {
      return { success: false, message: `能量不足！需要 ${energyCost} 能量`, effects: [] };
    }
    this.player.energy -= energyCost;

    const effects = this.calculateEffects(runes[0].type, runes.length);
    this.applyEffects(effects);

    runes.forEach(rune => { rune.matched = true; });
    this.refillGrid(runeIds);
    
    const comboBonus = runes.length >= 5 ? ' (连击！)' : runes.length >= 4 ? ' (完美！)' : '';
    this.battleLog.push(`✨ 连接 ${runes.length} 个${runes[0].type.name}符文${comboBonus}`);
    
    this.checkBattleEnd();
    
    return {
      success: true,
      message: '符文连接成功',
      effects
    };
  }

  calculateEffects(runeType, count) {
    const effects = [];
    const multiplier = 1 + (count - 3) * 0.5;
    const baseValue = Math.floor(runeType.baseValue * count * multiplier);

    switch (runeType.effect) {
      case 'damage':
        effects.push({ type: 'enemy_damage', value: baseValue, runeType: runeType.id });
        if (count >= 5) {
          effects.push({ type: 'player_energy', value: 10, runeType: runeType.id });
        }
        break;
      case 'heal':
        effects.push({ type: 'player_heal', value: baseValue, runeType: runeType.id });
        if (count >= 5) {
          effects.push({ type: 'player_shield', value: Math.floor(baseValue * 0.3), runeType: runeType.id });
        }
        break;
      case 'shield':
        effects.push({ type: 'player_shield', value: baseValue, runeType: runeType.id });
        if (count >= 4) {
          effects.push({ type: 'enemy_damage', value: Math.floor(baseValue * 0.4), runeType: runeType.id });
        }
        break;
      case 'energy':
        effects.push({ type: 'player_energy', value: baseValue * 2, runeType: runeType.id });
        if (count >= 4) {
          effects.push({ type: 'player_shield', value: Math.floor(baseValue * 0.5), runeType: runeType.id });
        }
        break;
    }
    return effects;
  }

  applyEffects(effects) {
    for (const effect of effects) {
      switch (effect.type) {
        case 'enemy_damage':
          this.dealDamageToEnemy(effect.value);
          this.battleLog.push(`💥 对 ${this.enemy.name} 造成 ${effect.value} 点伤害`);
          break;
        case 'player_heal':
          const healAmount = Math.min(effect.value, this.player.maxHp - this.player.hp);
          this.player.hp += healAmount;
          this.battleLog.push(`💚 恢复 ${healAmount} 点生命值`);
          break;
        case 'player_shield':
          this.player.shield += effect.value;
          this.battleLog.push(`🛡️ 获得 ${effect.value} 点护盾`);
          break;
        case 'player_energy':
          const energyGain = Math.min(effect.value, this.player.maxEnergy - this.player.energy);
          this.player.energy += energyGain;
          this.battleLog.push(`⚡ 获得 ${energyGain} 点能量`);
          break;
      }
    }
  }

  dealDamageToEnemy(damage) {
    let remaining = damage;
    if (this.enemy.shield > 0) {
      const shieldAbsorb = Math.min(this.enemy.shield, remaining);
      this.enemy.shield -= shieldAbsorb;
      remaining -= shieldAbsorb;
    }
    this.enemy.hp = Math.max(0, this.enemy.hp - remaining);
  }

  refillGrid(matchedIds) {
    const matchedSet = new Set(matchedIds);
    const level = LEVELS[this.currentLevelIndex];
    
    for (let col = 0; col < this.gridSize.cols; col++) {
      const column = [];
      for (let row = 0; row < this.gridSize.rows; row++) {
        if (!matchedSet.has(this.grid[row][col].id)) {
          column.push(this.grid[row][col]);
        }
      }
      while (column.length < this.gridSize.rows) {
        const typeId = level.runeTypes[Math.floor(Math.random() * level.runeTypes.length)];
        column.unshift({
          id: Date.now() + Math.floor(Math.random() * 100000),
          row: 0,
          col,
          type: RUNE_TYPES[typeId.toUpperCase()],
          matched: false,
          isNew: true
        });
      }
      for (let row = 0; row < this.gridSize.rows; row++) {
        column[row].row = row;
        column[row].col = col;
        delete column[row].isNew;
        this.grid[row][col] = column[row];
      }
    }
  }

  endTurn() {
    if (this.gameStatus !== 'playing') {
      return { message: '游戏已结束' };
    }

    if (this.turn === 'player') {
      this.turn = 'enemy';
      this.battleLog.push(`--- 第 ${this.turnCount} 回合 - 敌方行动 ---`);
      
      const damage = this.enemy.attack + Math.floor(Math.random() * 4);
      let remaining = damage;
      if (this.player.shield > 0) {
        const absorb = Math.min(this.player.shield, remaining);
        this.player.shield -= absorb;
        remaining -= absorb;
        if (absorb > 0) {
          this.battleLog.push(`🛡️ 护盾吸收了 ${absorb} 点伤害`);
        }
      }
      this.player.hp = Math.max(0, this.player.hp - remaining);
      if (remaining > 0) {
        this.battleLog.push(`👹 ${this.enemy.name} 攻击！造成 ${remaining} 点伤害`);
      }

      this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 10);
      
      this.checkBattleEnd();

      if (this.gameStatus === 'playing') {
        this.turn = 'player';
        this.turnCount++;
        this.battleLog.push(`--- 第 ${this.turnCount} 回合 - 你的行动 ---`);
      }
    }

    return {
      enemyAttack: true
    };
  }

  checkBattleEnd() {
    if (this.enemy.hp <= 0) {
      this.gameStatus = 'victory';
      this.battleLog.push(`🎉 胜利！击败了 ${this.enemy.name}！`);
      this.unlockRunes();
    } else if (this.player.hp <= 0) {
      this.gameStatus = 'defeat';
      this.battleLog.push(`💀 战败...你被 ${this.enemy.name} 击败了`);
    }
  }

  unlockRunes() {
    const level = LEVELS[this.currentLevelIndex];
    if (level) {
      for (const runeId of level.runeTypes) {
        if (!this.unlockedRunes.includes(runeId)) {
          this.unlockedRunes.push(runeId);
          this.battleLog.push(`🔓 解锁新符文: ${RUNE_TYPES[runeId.toUpperCase()].name}`);
        }
      }
    }
  }

  nextLevel() {
    if (this.currentLevelIndex < LEVELS.length - 1) {
      this.currentLevelIndex++;
      const healPercent = 0.3;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.floor(this.player.maxHp * healPercent));
      this.initLevel();
      return { leveledUp: true, newLevel: this.currentLevelIndex + 1 };
    } else {
      this.gameStatus = 'victory_all';
      return { leveledUp: false, message: '已通关所有关卡！' };
    }
  }

  restart() {
    this.currentLevelIndex = 0;
    this.player.hp = this.player.maxHp;
    this.player.shield = 0;
    this.player.energy = 30;
    this.initLevel();
  }

  getState() {
    return {
      player: { ...this.player },
      enemy: this.enemy ? { ...this.enemy } : null,
      grid: this.grid.map(row => row.map(r => ({
        id: r.id,
        row: r.row,
        col: r.col,
        type: { id: r.type.id, name: r.type.name, color: r.type.color, effect: r.type.effect }
      }))),
      gridSize: { ...this.gridSize },
      turn: this.turn,
      gameStatus: this.gameStatus,
      turnCount: this.turnCount,
      battleLog: this.battleLog.slice(-10),
      currentLevel: this.currentLevelIndex + 1,
      maxLevel: LEVELS.length,
      levelName: LEVELS[this.currentLevelIndex]?.name || ''
    };
  }

  getUnlockedRunes() {
    return this.unlockedRunes.map(id => ({
      id,
      ...RUNE_TYPES[id.toUpperCase()]
    }));
  }
}

module.exports = { GameEngine, RUNE_TYPES, LEVELS };
