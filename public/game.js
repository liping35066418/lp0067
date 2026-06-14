const API_BASE = 'http://localhost:9757/api';

const RUNE_ICONS = {
  fire: '🔥',
  water: '💧',
  earth: '🌍',
  wind: '🍃',
  thunder: '⚡',
  light: '✨',
  dark: '🌑'
};

const RUNE_GRADIENT_STOPS = {
  fire: ['#ff8866', '#cc2222'],
  water: ['#66aaff', '#2255aa'],
  earth: ['#ddbb77', '#8b6914'],
  wind: ['#77e6aa', '#22aa66'],
  thunder: ['#ffee88', '#b8981a'],
  light: ['#ffffff', '#dddd99'],
  dark: ['#bb77dd', '#5b2c7a']
};

class RuneGame {
  constructor() {
    this.sessionId = null;
    this.gameState = null;
    this.canvas = null;
    this.ctx = null;
    this.runeSize = 60;
    this.runeGap = 10;
    this.gridOffsetX = 0;
    this.gridOffsetY = 0;
    this.selectedRunes = [];
    this.isDragging = false;
    this.currentMousePos = { x: 0, y: 0 };
    this.animations = [];
    this.runeAnimStates = new Map();
    this.lastUnlockedRunes = [];
    
    this.initElements();
    this.bindEvents();
    this.animate();
  }

  initElements() {
    this.startScreen = document.getElementById('start-screen');
    this.gameScreen = document.getElementById('game-screen');
    this.startBtn = document.getElementById('start-btn');
    this.playerNameInput = document.getElementById('player-name');
    this.canvas = document.getElementById('rune-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.effectsLayer = document.getElementById('effects-layer');
    this.endTurnBtn = document.getElementById('end-turn-btn');
    this.pauseBtn = document.getElementById('pause-btn');
    this.restartBtn = document.getElementById('restart-btn');
    this.pauseModal = document.getElementById('pause-modal');
    this.resumeBtn = document.getElementById('resume-btn');
    this.quitBtn = document.getElementById('quit-btn');
    this.victoryModal = document.getElementById('victory-modal');
    this.nextLevelBtn = document.getElementById('next-level-btn');
    this.victoryRestartBtn = document.getElementById('victory-restart-btn');
    this.defeatModal = document.getElementById('defeat-modal');
    this.defeatRestartBtn = document.getElementById('defeat-restart-btn');
    this.completeModal = document.getElementById('complete-modal');
    this.completeRestartBtn = document.getElementById('complete-restart-btn');
    this.logContent = document.getElementById('log-content');
  }

  bindEvents() {
    this.startBtn.addEventListener('click', () => this.startGame());
    
    this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
    this.canvas.addEventListener('mouseup', () => this.onMouseUp());
    this.canvas.addEventListener('mouseleave', () => this.onMouseUp());
    
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      this.onMouseDown({ clientX: touch.clientX, clientY: touch.clientY });
    });
    this.canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      this.onMouseMove({ clientX: touch.clientX, clientY: touch.clientY });
    });
    this.canvas.addEventListener('touchend', (e) => {
      e.preventDefault();
      this.onMouseUp();
    });
    
    this.endTurnBtn.addEventListener('click', () => this.endTurn());
    this.pauseBtn.addEventListener('click', () => this.showPause());
    this.restartBtn.addEventListener('click', () => this.restart());
    this.resumeBtn.addEventListener('click', () => this.hidePause());
    this.quitBtn.addEventListener('click', () => this.quitToMenu());
    
    this.nextLevelBtn.addEventListener('click', () => this.nextLevel());
    this.victoryRestartBtn.addEventListener('click', () => { this.hideAllModals(); this.restart(); });
    this.defeatRestartBtn.addEventListener('click', () => { this.hideAllModals(); this.restart(); });
    this.completeRestartBtn.addEventListener('click', () => { this.hideAllModals(); this.restart(); });
  }

  async startGame() {
    const playerName = this.playerNameInput.value.trim() || '勇者';
    try {
      const res = await fetch(`${API_BASE}/game/new`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerName })
      });
      const data = await res.json();
      this.sessionId = data.sessionId;
      this.gameState = data.state;
      this.lastUnlockedRunes = [...this.gameState.grid.flat().map(r => r.type.id)].filter(
        (v, i, a) => a.indexOf(v) === i
      );
      this.startScreen.classList.add('hidden');
      this.gameScreen.classList.remove('hidden');
      document.getElementById('player-name-display').textContent = playerName;
      this.setupCanvas();
      this.updateUI();
    } catch (e) {
      alert('无法连接游戏服务器，请确保服务器已启动。');
      console.error(e);
    }
  }

  setupCanvas() {
    const wrapper = document.getElementById('rune-grid-wrapper');
    const { rows, cols } = this.gameState.gridSize;
    
    const maxWidth = wrapper.clientWidth - 36;
    const maxHeight = wrapper.clientHeight - 36;
    
    const sizeByWidth = Math.floor((maxWidth - (cols - 1) * this.runeGap) / cols);
    const sizeByHeight = Math.floor((maxHeight - (rows - 1) * this.runeGap) / rows);
    this.runeSize = Math.max(40, Math.min(80, Math.min(sizeByWidth, sizeByHeight)));
    
    const totalWidth = cols * this.runeSize + (cols - 1) * this.runeGap;
    const totalHeight = rows * this.runeSize + (rows - 1) * this.runeGap;
    
    this.canvas.width = totalWidth;
    this.canvas.height = totalHeight;
    
    this.gridOffsetX = 0;
    this.gridOffsetY = 0;
  }

  getRuneCenter(rune) {
    const x = this.gridOffsetX + rune.col * (this.runeSize + this.runeGap) + this.runeSize / 2;
    const y = this.gridOffsetY + rune.row * (this.runeSize + this.runeGap) + this.runeSize / 2;
    return { x, y };
  }

  getRuneAtPos(px, py) {
    if (!this.gameState) return null;
    const rect = this.canvas.getBoundingClientRect();
    const x = (px - rect.left) * (this.canvas.width / rect.width);
    const y = (py - rect.top) * (this.canvas.height / rect.height);
    
    for (const row of this.gameState.grid) {
      for (const rune of row) {
        const center = this.getRuneCenter(rune);
        const dx = x - center.x;
        const dy = y - center.y;
        if (Math.sqrt(dx * dx + dy * dy) <= this.runeSize / 2) {
          return rune;
        }
      }
    }
    return null;
  }

  onMouseDown(e) {
    if (!this.gameState || this.gameState.turn !== 'player' || this.gameState.gameStatus !== 'playing') return;
    
    const rune = this.getRuneAtPos(e.clientX, e.clientY);
    if (rune) {
      this.isDragging = true;
      this.selectedRunes = [rune];
      this.currentMousePos = this.getCanvasMousePos(e);
      this.playRunePulse(rune);
    }
  }

  onMouseMove(e) {
    this.currentMousePos = this.getCanvasMousePos(e);
    
    if (!this.isDragging || this.selectedRunes.length === 0) return;
    
    const rune = this.getRuneAtPos(e.clientX, e.clientY);
    if (!rune) return;
    
    if (this.selectedRunes.length >= 2) {
      const prevRune = this.selectedRunes[this.selectedRunes.length - 2];
      if (prevRune.id === rune.id) {
        const last = this.selectedRunes.pop();
        this.playRunePulse(last, true);
        return;
      }
    }
    
    const lastRune = this.selectedRunes[this.selectedRunes.length - 1];
    if (rune.id === lastRune.id) return;
    
    const alreadySelected = this.selectedRunes.some(r => r.id === rune.id);
    if (alreadySelected) return;
    
    if (rune.type.id !== lastRune.type.id) return;
    
    const rowDiff = Math.abs(rune.row - lastRune.row);
    const colDiff = Math.abs(rune.col - lastRune.col);
    if (rowDiff > 1 || colDiff > 1) return;
    
    this.selectedRunes.push(rune);
    this.playRunePulse(rune);
  }

  async onMouseUp() {
    if (!this.isDragging) return;
    
    this.isDragging = false;
    
    if (this.selectedRunes.length >= 3) {
      const runeIds = this.selectedRunes.map(r => r.id);
      this.playMatchAnimation([...this.selectedRunes]);
      
      try {
        const res = await fetch(`${API_BASE}/game/connect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: this.sessionId, runeIds })
        });
        const data = await res.json();
        
        if (data.success) {
          this.gameState = data.state;
          if (data.effects && data.effects.length) {
            this.playEffects(data.effects);
          }
          this.updateUI();
          this.checkGameEnd();
        } else {
          this.showToast(data.message);
        }
      } catch (e) {
        console.error(e);
      }
    }
    
    for (const rune of this.selectedRunes) {
      const state = this.runeAnimStates.get(rune.id);
      if (state) state.highlight = false;
    }
    this.selectedRunes = [];
  }

  getCanvasMousePos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (this.canvas.width / rect.width),
      y: (e.clientY - rect.top) * (this.canvas.height / rect.height)
    };
  }

  playRunePulse(rune, reverse = false) {
    const state = this.runeAnimStates.get(rune.id) || {};
    state.highlight = !reverse;
    state.pulseTime = Date.now();
    state.pulseDir = reverse ? -1 : 1;
    this.runeAnimStates.set(rune.id, state);
  }

  playMatchAnimation(runes) {
    runes.forEach(rune => {
      const state = this.runeAnimStates.get(rune.id) || {};
      state.matchTime = Date.now();
      this.runeAnimStates.set(rune.id, state);
    });
  }

  playEffects(effects) {
    let delay = 0;
    for (const effect of effects) {
      setTimeout(() => {
        switch (effect.type) {
          case 'enemy_damage':
            this.spawnDamageNumber('enemy', effect.value, 'damage');
            this.flashScreen('damage');
            this.shakeCard('enemy');
            break;
          case 'player_heal':
            this.spawnDamageNumber('player', effect.value, 'heal');
            this.flashScreen('heal');
            break;
          case 'player_shield':
            this.spawnDamageNumber('player', effect.value, 'shield');
            break;
          case 'player_energy':
            this.spawnDamageNumber('player', effect.value, 'energy');
            break;
        }
      }, delay);
      delay += 200;
    }
  }

  spawnDamageNumber(target, value, type) {
    const card = target === 'player' 
      ? document.querySelector('.player-card') 
      : document.querySelector('.enemy-card');
    if (!card) return;
    
    const rect = card.getBoundingClientRect();
    const effectsRect = this.effectsLayer.getBoundingClientRect();
    
    const num = document.createElement('div');
    num.className = `damage-number ${type}`;
    num.textContent = (type === 'damage' ? '-' : '+') + value;
    num.style.left = (rect.left - effectsRect.left + rect.width / 2 - 30 + (Math.random() * 60 - 30)) + 'px';
    num.style.top = (rect.top - effectsRect.top + rect.height / 3) + 'px';
    this.effectsLayer.appendChild(num);
    
    setTimeout(() => num.remove(), 1200);
  }

  flashScreen(type) {
    const flash = document.createElement('div');
    flash.className = `screen-flash ${type}`;
    document.body.appendChild(flash);
    setTimeout(() => flash.remove(), 500);
  }

  shakeCard(target) {
    const card = target === 'player' 
      ? document.querySelector('.player-card') 
      : document.querySelector('.enemy-card');
    if (!card) return;
    card.classList.remove('shake');
    void card.offsetWidth;
    card.classList.add('shake');
  }

  showToast(message) {
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed; top: 80px; left: 50%; transform: translateX(-50%);
      background: rgba(231, 76, 60, 0.95); color: white; padding: 12px 24px;
      border-radius: 10px; font-weight: 600; z-index: 9999;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      animation: fadeIn 0.3s ease, fadeIn 0.3s ease reverse 1.5s forwards;
    `;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 1800);
  }

  async endTurn() {
    if (!this.gameState || this.gameState.turn !== 'player' || this.gameState.gameStatus !== 'playing') return;
    
    try {
      this.endTurnBtn.disabled = true;
      const res = await fetch(`${API_BASE}/game/end-turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: this.sessionId })
      });
      const data = await res.json();
      this.gameState = data.state;
      
      if (data.enemyAttack) {
        setTimeout(() => {
          this.shakeCard('player');
          this.flashScreen('damage');
          this.spawnDamageNumber('player', 
            Math.max(0, (this.gameState.enemy?.attack || 0)), 'damage');
        }, 300);
      }
      
      setTimeout(() => {
        this.updateUI();
        this.checkGameEnd();
        this.endTurnBtn.disabled = false;
      }, 800);
    } catch (e) {
      console.error(e);
      this.endTurnBtn.disabled = false;
    }
  }

  async restart() {
    if (!this.sessionId) return;
    try {
      const res = await fetch(`${API_BASE}/game/restart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: this.sessionId })
      });
      const data = await res.json();
      this.gameState = data.state;
      this.setupCanvas();
      this.updateUI();
    } catch (e) {
      console.error(e);
    }
  }

  async nextLevel() {
    if (!this.sessionId) return;
    try {
      const res = await fetch(`${API_BASE}/game/next-level`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: this.sessionId })
      });
      const data = await res.json();
      this.gameState = data.state;
      this.hideAllModals();
      this.setupCanvas();
      this.updateUI();
    } catch (e) {
      console.error(e);
    }
  }

  checkGameEnd() {
    const status = this.gameState?.gameStatus;
    if (status === 'victory') {
      setTimeout(() => this.showVictory(), 600);
    } else if (status === 'defeat') {
      setTimeout(() => this.showDefeat(), 600);
    } else if (status === 'victory_all') {
      setTimeout(() => this.showComplete(), 600);
    }
  }

  async showVictory() {
    try {
      const res = await fetch(`${API_BASE}/levels/unlocked/${this.sessionId}`);
      const data = await res.json();
      const newUnlocks = data.unlockedRunes.filter(
        r => !this.lastUnlockedRunes.includes(r.id)
      );
      this.lastUnlockedRunes = data.unlockedRunes.map(r => r.id);
      
      const unlockedDiv = document.getElementById('unlocked-runes');
      unlockedDiv.innerHTML = '';
      if (newUnlocks.length > 0) {
        const title = document.createElement('p');
        title.style.cssText = 'color: #ffd700; margin-top: 10px;';
        title.textContent = '🎁 解锁新符文：';
        unlockedDiv.appendChild(title);
        newUnlocks.forEach((rune, idx) => {
          const item = document.createElement('div');
          item.className = `unlocked-rune-item ${rune.id}`;
          item.style.animationDelay = (idx * 0.15) + 's';
          item.textContent = `${RUNE_ICONS[rune.id]} ${rune.name}`;
          unlockedDiv.appendChild(item);
        });
      }
    } catch (e) {}
    
    document.getElementById('victory-message').textContent = 
      `击败了 ${this.gameState.enemy?.name}！`;
    
    if (this.gameState.currentLevel >= this.gameState.maxLevel) {
      this.nextLevelBtn.textContent = '🏆 通关！';
    } else {
      this.nextLevelBtn.textContent = '下一关 →';
    }
    
    this.victoryModal.classList.remove('hidden');
  }

  showDefeat() {
    this.defeatModal.classList.remove('hidden');
  }

  showComplete() {
    this.hideAllModals();
    this.completeModal.classList.remove('hidden');
  }

  showPause() {
    this.pauseModal.classList.remove('hidden');
  }

  hidePause() {
    this.pauseModal.classList.add('hidden');
  }

  hideAllModals() {
    this.pauseModal.classList.add('hidden');
    this.victoryModal.classList.add('hidden');
    this.defeatModal.classList.add('hidden');
    this.completeModal.classList.add('hidden');
  }

  quitToMenu() {
    this.hideAllModals();
    this.gameScreen.classList.add('hidden');
    this.startScreen.classList.remove('hidden');
    this.sessionId = null;
    this.gameState = null;
  }

  updateUI() {
    if (!this.gameState) return;
    
    const { player, enemy, turn, turnCount, battleLog, currentLevel, maxLevel, levelName } = this.gameState;
    
    document.getElementById('player-hp').textContent = player.hp;
    document.getElementById('player-max-hp').textContent = player.maxHp;
    document.getElementById('player-hp-bar').style.width = (player.hp / player.maxHp * 100) + '%';
    this.flashBar('player-hp-bar', player.hp);
    
    document.getElementById('player-energy').textContent = player.energy;
    document.getElementById('player-max-energy').textContent = player.maxEnergy;
    document.getElementById('player-energy-bar').style.width = (player.energy / player.maxEnergy * 100) + '%';
    
    const playerShieldWrap = document.getElementById('player-shield-wrap');
    const playerShieldEl = document.getElementById('player-shield');
    playerShieldEl.textContent = player.shield;
    playerShieldWrap.classList.toggle('hidden', player.shield <= 0);
    
    if (enemy) {
      document.getElementById('enemy-name').textContent = enemy.name;
      document.getElementById('enemy-hp').textContent = enemy.hp;
      document.getElementById('enemy-max-hp').textContent = enemy.maxHp;
      document.getElementById('enemy-hp-bar').style.width = (enemy.hp / enemy.maxHp * 100) + '%';
      this.flashBar('enemy-hp-bar', enemy.hp);
      document.getElementById('enemy-attack').textContent = enemy.attack;
      
      const enemyShieldWrap = document.getElementById('enemy-shield-wrap');
      const enemyShieldEl = document.getElementById('enemy-shield');
      enemyShieldEl.textContent = enemy.shield || 0;
      enemyShieldWrap.classList.toggle('hidden', !enemy.shield || enemy.shield <= 0);
    }
    
    const turnBadge = document.getElementById('turn-badge');
    turnBadge.textContent = turn === 'player' ? '你的回合' : '敌方回合';
    turnBadge.className = `turn-badge ${turn === 'player' ? 'player-turn' : 'enemy-turn'}`;
    document.getElementById('turn-count').textContent = `回合 ${turnCount}`;
    
    document.getElementById('current-level').textContent = currentLevel;
    document.getElementById('max-level').textContent = maxLevel;
    document.getElementById('level-name').textContent = levelName;
    
    this.logContent.innerHTML = '';
    for (const entry of battleLog.slice(-8)) {
      const div = document.createElement('div');
      div.className = 'log-entry';
      div.textContent = entry;
      this.logContent.appendChild(div);
    }
    this.logContent.scrollTop = this.logContent.scrollHeight;
    
    this.endTurnBtn.disabled = turn !== 'player' || this.gameState.gameStatus !== 'playing';
  }

  flashBar(barId, currentValue) {
    const bar = document.getElementById(barId);
    if (!bar) return;
    const lastValue = parseFloat(bar.dataset.lastValue || currentValue);
    if (currentValue !== lastValue && lastValue !== currentValue) {
      bar.classList.remove('flash');
      void bar.offsetWidth;
      bar.classList.add('flash');
    }
    bar.dataset.lastValue = currentValue;
  }

  animate() {
    this.render();
    requestAnimationFrame(() => this.animate());
  }

  render() {
    if (!this.ctx || !this.gameState) return;
    
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    this.drawConnectionLine();
    this.drawGrid();
  }

  drawConnectionLine() {
    if (this.selectedRunes.length === 0) return;
    
    const { ctx } = this;
    const firstType = this.selectedRunes[0].type;
    const gradient = ctx.createLinearGradient(0, 0, this.canvas.width, this.canvas.height);
    gradient.addColorStop(0, RUNE_GRADIENT_STOPS[firstType.id][0]);
    gradient.addColorStop(1, RUNE_GRADIENT_STOPS[firstType.id][1]);
    
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = firstType.color;
    ctx.shadowBlur = 20;
    
    ctx.beginPath();
    const firstCenter = this.getRuneCenter(this.selectedRunes[0]);
    ctx.moveTo(firstCenter.x, firstCenter.y);
    
    for (let i = 1; i < this.selectedRunes.length; i++) {
      const center = this.getRuneCenter(this.selectedRunes[i]);
      ctx.lineTo(center.x, center.y);
    }
    
    if (this.isDragging) {
      ctx.lineTo(this.currentMousePos.x, this.currentMousePos.y);
    }
    
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  drawGrid() {
    const now = Date.now();
    for (const row of this.gameState.grid) {
      for (const rune of row) {
        this.drawRune(rune, now);
      }
    }
  }

  drawRune(rune, now) {
    const { ctx } = this;
    const center = this.getRuneCenter(rune);
    const animState = this.runeAnimStates.get(rune.id) || {};
    
    let scale = 1;
    let alpha = 1;
    let rotation = 0;
    
    const selected = this.selectedRunes.some(r => r.id === rune.id);
    
    if (animState.pulseTime) {
      const elapsed = now - animState.pulseTime;
      if (elapsed < 300) {
        const t = elapsed / 300;
        const pulse = Math.sin(t * Math.PI) * 0.15;
        scale += pulse;
      }
    }
    
    if (selected) {
      scale = 1.1;
      rotation = Math.sin(now / 200) * 0.05;
    }
    
    if (animState.matchTime) {
      const elapsed = now - animState.matchTime;
      if (elapsed < 400) {
        const t = elapsed / 400;
        scale = 1.1 + t * 0.5;
        alpha = 1 - t;
        rotation = t * Math.PI * 2;
      }
    }
    
    const size = this.runeSize * scale;
    const half = size / 2;
    const color = rune.type.color;
    const stops = RUNE_GRADIENT_STOPS[rune.type.id];
    
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(rotation);
    ctx.globalAlpha = alpha;
    
    if (selected) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 25;
    }
    
    const grad = ctx.createLinearGradient(-half, -half, half, half);
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(1, stops[1]);
    
    const radius = Math.min(14, size * 0.22);
    this.roundRect(ctx, -half, -half, size, size, radius);
    
    ctx.fillStyle = grad;
    ctx.fill();
    
    ctx.strokeStyle = selected ? '#ffffff' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.stroke();
    
    ctx.shadowBlur = 0;
    ctx.globalAlpha = alpha;
    
    const fontSize = Math.floor(size * 0.5);
    ctx.font = `${fontSize}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    if (rune.type.id === 'light') {
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowBlur = 2;
    }
    
    ctx.fillStyle = rune.type.id === 'thunder' ? '#5a4400' : 
                    rune.type.id === 'light' ? '#5a4a00' : '#ffffff';
    ctx.fillText(RUNE_ICONS[rune.type.id] || '?', 0, 2);
    
    ctx.restore();
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

window.addEventListener('load', () => {
  window.game = new RuneGame();
  
  window.addEventListener('resize', () => {
    if (window.game && window.game.gameState) {
      window.game.setupCanvas();
    }
  });
});
