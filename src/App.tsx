import { useCallback, useEffect, useRef, useState } from 'react';
import { PixelIcon } from './components/PixelIcon';
import { BattleGame, initialView, SUPPLY_CARD_LABELS, supplyCardMaxed } from './game/engine';
import type { GameMode, GameView, SupplyCardId, WavePreviewItem } from './game/engine';
import type { Direction } from './game/art';
import { ArcadeSound } from './game/sound';
import { TelemetryLog } from './game/telemetry';

const pad = (n: number, digits = 2) => String(n).padStart(digits, '0');
const readSetting = (key: string, fallback: string) => {
  try { return localStorage.getItem(`pixelarcade.${key}`) ?? fallback; } catch { return fallback; }
};
const saveSetting = (key: string, value: string) => {
  try { localStorage.setItem(`pixelarcade.${key}`, value); } catch { /* Storage is optional in private browsing. */ }
};
const moveKeys: Record<string, Direction> = {
  KeyW: 'up', ArrowUp: 'up', KeyD: 'right', ArrowRight: 'right',
  KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left',
};
const modeLabels: Record<GameMode, [string, string]> = {
  ready: ['准备就绪', 'STANDBY'], supply: ['战前配给', 'SUPPLY'], playing: ['战斗进行中', 'IN BATTLE'], paused: ['战斗已暂停', 'PAUSED'],
  gameover: ['战斗结束', 'GAME OVER'], cleared: ['战区已清除', 'STAGE CLEAR'],
};
const actionLabels: Record<GameMode, string> = {
  ready: '开始游戏', supply: '选择配给', playing: '暂停游戏', paused: '继续游戏', gameover: '重新挑战', cleared: '下一关卡',
};
const waveLabel = (wave: WavePreviewItem[]) => {
  if (!wave.length) return '下一波：无敌军增援';
  const hunters = wave.filter(item => item.role === 'hunter').length;
  const silvers = wave.filter(item => item.color === 'silver').length;
  return `下一波 ${wave.length} 辆：猎手 ${hunters}、突击 ${wave.length - hunters}（含银坦克 ${silvers}）`;
};

export default function App() {
  const [view, setView] = useState<GameView>({ ...initialView });
  const [highScore, setHighScore] = useState(() => Math.max(0, Number(readSetting('hiscore', '0')) || 0));
  const [soundOn, setSoundOn] = useState(() => readSetting('sound', 'on') === 'on');
  const [crt, setCrt] = useState(() => readSetting('crt', 'on') === 'on');
  const [fullscreen, setFullscreen] = useState(false);
  const [focusView, setFocusView] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [heldKeys, setHeldKeys] = useState<Set<string>>(new Set());
  const [sound] = useState(() => new ArcadeSound());
  const [telemetry] = useState(() => new TelemetryLog());
  const [stageIntro, setStageIntro] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<BattleGame | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const resumeAfterDialog = useRef(false);
  const introTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!canvasRef.current) return;
    const game = new BattleGame(canvasRef.current, sound, setView, telemetry);
    gameRef.current = game;
    return () => { game.destroy(); gameRef.current = null; clearTimeout(introTimer.current); };
  }, [sound, telemetry]);

  useEffect(() => {
    sound.enabled = soundOn;
    saveSetting('sound', soundOn ? 'on' : 'off');
  }, [soundOn, sound]);

  useEffect(() => {
    if (view.score > highScore) {
      setHighScore(view.score);
      saveSetting('hiscore', String(view.score));
    }
  }, [view.score, highScore]);

  useEffect(() => {
    const change = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (resetOpen && dialog && !dialog.open) dialog.showModal();
    else if (!resetOpen && dialog?.open) dialog.close();
  }, [resetOpen]);

  const announceStage = useCallback((stage: number) => {
    clearTimeout(introTimer.current);
    setStageIntro(stage);
    introTimer.current = setTimeout(() => setStageIntro(0), 1250);
  }, []);

  const action = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    sound.unlock();
    const previous = game.view.mode;
    game.toggle();
    if (previous === 'ready' || previous === 'gameover' || previous === 'cleared') announceStage(game.view.stage);
    setHeldKeys(new Set());
    canvasRef.current?.focus({ preventScroll: true });
  }, [announceStage, sound]);

  const pickSupply = useCallback((card: SupplyCardId) => {
    const game = gameRef.current;
    if (!game) return;
    sound.unlock();
    if (game.chooseSupply(card)) announceStage(game.view.stage);
    canvasRef.current?.focus({ preventScroll: true });
  }, [announceStage, sound]);

  const askReset = useCallback(() => {
    if (!gameRef.current) return;
    sound.unlock();
    sound.play('select');
    resumeAfterDialog.current = gameRef.current.view.mode === 'playing';
    gameRef.current.pause();
    gameRef.current.clearInput();
    setHeldKeys(new Set());
    setResetOpen(true);
  }, [sound]);

  const cancelReset = useCallback(() => {
    setResetOpen(false);
    if (resumeAfterDialog.current) gameRef.current?.resume();
    resumeAfterDialog.current = false;
    canvasRef.current?.focus({ preventScroll: true });
  }, []);

  const confirmReset = () => {
    sound.unlock();
    setResetOpen(false);
    resumeAfterDialog.current = false;
    gameRef.current?.restart();
    announceStage(1);
    canvasRef.current?.focus({ preventScroll: true });
  };

  const exportTelemetry = useCallback(() => {
    sound.unlock();
    try {
      const json = telemetry.exportJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `tank-telemetry-${Date.now()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { /* Download is best-effort; the game keeps running. */ }
    if (gameRef.current?.view.mode === 'playing') canvasRef.current?.focus({ preventScroll: true });
  }, [sound, telemetry]);

  const markKey = useCallback((key: string, down: boolean) => {
    setHeldKeys(old => {
      if (old.has(key) === down) return old;
      const next = new Set(old);
      if (down) next.add(key); else next.delete(key);
      return next;
    });
  }, []);

  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game || resetOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape' && focusView) { setFocusView(false); return; }
      if ((e.code === 'Space' || e.code === 'Enter') && e.target instanceof HTMLButtonElement) return;
      if (['Enter', 'NumpadEnter', 'Escape', 'KeyP', 'KeyR', 'Space', 'KeyJ', 'Digit1', 'Numpad1', 'Digit2', 'Numpad2', ...Object.keys(moveKeys)].includes(e.code)) e.preventDefault();
      else return;
      if (e.repeat) return;
      sound.unlock();
      if (e.code === 'KeyR') { askReset(); return; }
      if (game.view.mode === 'supply') {
        const offer = game.view.supplyOffer;
        if (offer) {
          if (e.code === 'Digit1' || e.code === 'Numpad1') pickSupply(offer[0]);
          else if (e.code === 'Digit2' || e.code === 'Numpad2') pickSupply(offer[1]);
        }
        return;
      }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { action(); return; }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (game.view.mode === 'playing' || game.view.mode === 'paused') action();
        return;
      }
      if (game.view.mode === 'ready') { game.start(); announceStage(1); }
      if (game.view.mode !== 'playing') return;
      if (moveKeys[e.code]) { game.press(moveKeys[e.code]); markKey(moveKeys[e.code], true); }
      if (e.code === 'Space' || e.code === 'KeyJ') { game.fire(true); markKey('fire', true); }
    };
    const keyup = (e: KeyboardEvent) => {
      if (moveKeys[e.code]) { gameRef.current?.release(moveKeys[e.code]); markKey(moveKeys[e.code], false); }
      if (e.code === 'Space' || e.code === 'KeyJ') { gameRef.current?.fire(false); markKey('fire', false); }
    };
    const blur = () => { gameRef.current?.clearInput(); gameRef.current?.pause(); setHeldKeys(new Set()); };
    const hidden = () => { if (document.hidden) blur(); };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [action, announceStage, askReset, focusView, markKey, pickSupply, resetOpen, sound]);

  const toggleSound = () => {
    sound.unlock();
    sound.enabled = !soundOn;
    setSoundOn(!soundOn);
    if (!soundOn) sound.play('select');
    if (gameRef.current?.view.mode === 'playing') canvasRef.current?.focus({ preventScroll: true });
  };

  const toggleFullscreen = async () => {
    sound.unlock();
    sound.play('select');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (focusView) setFocusView(false);
      else if (shellRef.current?.requestFullscreen) await shellRef.current.requestFullscreen();
      else setFocusView(true);
    } catch { setFocusView(v => !v); }
  };

  const touchInput = (key: Direction | 'fire', down: boolean) => {
    const game = gameRef.current;
    if (!game || resetOpen || game.view.mode === 'supply') return;
    if (down) {
      sound.unlock();
      if (game.view.mode === 'ready') { game.start(); announceStage(1); }
    }
    if (key === 'fire') game.fire(down);
    else if (down) game.press(key); else game.release(key);
    markKey(key, down && game.view.mode === 'playing');
  };

  const touchHandlers = (key: Direction | 'fire') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      touchInput(key, true);
    },
    onPointerUp: () => touchInput(key, false),
    onPointerCancel: () => touchInput(key, false),
    onLostPointerCapture: () => touchInput(key, false),
  });
  const overlayOpen = view.mode === 'paused' || view.mode === 'gameover' || view.mode === 'cleared';
  const expanded = fullscreen || focusView;

  return (
    <div ref={shellRef} className={`arcade-shell ${focusView ? 'focus-view' : ''} ${expanded ? 'is-expanded' : ''}`}>
      <header className="masthead">
        <div className="page-width masthead-inner flex items-center justify-between">
          <div className="brand-lockup flex items-center">
            <PixelIcon name="brand" size={29} className="brand-tank" />
            <span className="brand-wordmark">PIXEL ARCADE</span>
            <span className="brand-divider" />
            <span className="brand-chinese">像素街机厅</span>
          </div>
          <div className="header-controls flex items-center">
            <span className="system-state"><i className="online-light" />SYSTEM ONLINE</span>
            <span className="header-separator" />
            <button className="telemetry-export" onClick={exportTelemetry} aria-label="导出本机对局记录" title="导出本机对局记录（JSON，仅保存在本机）">导出记录</button>
            <button className={`audio-toggle ${soundOn ? 'is-on' : ''}`} onClick={toggleSound} aria-label={soundOn ? '关闭音效' : '开启音效'} aria-pressed={soundOn} title={soundOn ? '关闭街机音效' : '开启街机音效'}>
              <PixelIcon name={soundOn ? 'speaker' : 'muted'} size={17} /><span>音效{soundOn ? '开启' : '关闭'}</span>
            </button>
            <button className="fullscreen-toggle" onClick={toggleFullscreen} aria-label={expanded ? '退出全屏' : '进入全屏'} title={expanded ? '退出全屏' : '全屏游戏'}><PixelIcon name={expanded ? 'collapse' : 'expand'} size={18} /></button>
          </div>
        </div>
      </header>

      <main className="page-width main-content">
        <section className="game-heading" aria-labelledby="game-title">
          <div className="title-group">
            <div className="archive-label"><span className="triple-bars"><i /><i /><i /></span> FC CLASSICS <span className="archive-slash">/</span> CARTRIDGE NO. 001</div>
            <div className="title-line flex items-center">
              <h1 id="game-title">坦克大战</h1>
              <div className="english-title"><span>BATTLE CITY</span><small>8-BIT TANK COMBAT</small></div>
            </div>
          </div>
          <div className="high-score">
            <PixelIcon name="trophy" size={27} className="trophy-icon" />
            <div><div className="high-score-label">最高纪录 <span>HI-SCORE</span></div><div className="high-score-value">{pad(highScore, 6)}</div></div>
          </div>
        </section>

        <div className="game-layout">
          <section className="battle-cabinet" aria-labelledby="battlefield-title">
            <div className="cabinet-top flex items-center justify-between">
              <div className="cabinet-label flex items-center"><span className="field-indicator" /><h2 id="battlefield-title">战斗区域</h2><span className="field-en">BATTLEFIELD</span></div>
              <div className="channel-tag"><span className="signal-bars"><i /><i /><i /></span> CH. 01 <span className="case-screw" /></div>
            </div>
            <div className="screen-bezel">
              <div className={`game-screen ${crt ? 'with-crt' : ''}`}>
                <canvas ref={canvasRef} className="battle-canvas" tabIndex={0} aria-label="坦克大战战场，金色坦克为玩家，红色坦克为敌军" aria-describedby="play-instructions">您的浏览器需要支持 Canvas 才能显示战场。</canvas>
                <div className="crt-lines" aria-hidden="true" />
                {stageIntro > 0 && view.mode === 'playing' && <div className="stage-intro" key={stageIntro}><span>STAGE {pad(stageIntro)}</span><small>作战开始</small></div>}
                {view.mode === 'supply' && view.supplyOffer && !resetOpen && (
                  <div className="screen-overlay overlay-supply">
                    <div className="overlay-content supply-content">
                      <div className="overlay-kicker"><i />SUPPLY DROP<i /></div>
                      <h3>战前配给</h3>
                      <p>二选一，效果整局保留</p>
                      <div className="supply-cards">
                        {view.supplyOffer.map((card, i) => {
                          const maxed = supplyCardMaxed(card, view.supplyTaken);
                          return (
                            <button key={card} type="button" className={`supply-card ${maxed ? 'is-maxed' : ''}`} onClick={() => pickSupply(card)}>
                              <span className="supply-key">{i + 1}</span>
                              <strong>{SUPPLY_CARD_LABELS[card].name}</strong>
                              {maxed && <em className="supply-maxed">已满层</em>}
                              <small>{SUPPLY_CARD_LABELS[card].detail}</small>
                            </button>
                          );
                        })}
                      </div>
                      <p className="supply-hint">按 1 / 2 选择</p>
                    </div>
                  </div>
                )}
                {overlayOpen && !resetOpen && (
                  <div className={`screen-overlay overlay-${view.mode}`}>
                    <div className="overlay-content">
                      <div className="overlay-kicker"><i />{view.mode === 'paused' ? 'SYSTEM PAUSED' : view.mode === 'cleared' ? 'MISSION COMPLETE' : 'GAME OVER'}<i /></div>
                      <h3>{view.mode === 'paused' ? '游戏暂停' : view.mode === 'cleared' ? '战区肃清' : view.baseAlive ? '战斗结束' : '基地失守'}</h3>
                      <p>{view.mode === 'paused' ? '战场已冻结，随时准备归队。' : view.mode === 'cleared' ? `第 ${pad(view.stage)} 关完成，基地防守成功。` : `到达关卡 ${pad(view.stage)} / 最终得分 ${pad(view.score, 6)}`}</p>
                      {view.mode === 'cleared' && view.clearBreakdown && (
                        <dl className="clear-breakdown">
                          <div><dt>过关奖励</dt><dd>+{view.clearBreakdown.base}</dd></div>
                          <div><dt>基地耐久 ×{view.baseDurability}</dt><dd>+{view.clearBreakdown.durability}</dd></div>
                          <div><dt>剩余生命 ×{view.lives}</dt><dd>+{view.clearBreakdown.lives}</dd></div>
                          <div><dt>合计</dt><dd>+{view.clearBreakdown.total}</dd></div>
                        </dl>
                      )}
                      <button className="arcade-button overlay-button" onClick={action}><PixelIcon name="play" size={16} />{actionLabels[view.mode]}<PixelIcon name="enter" size={16} /></button>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="cabinet-bottom flex items-center justify-between">
              <div className={`battle-status status-${view.mode}`} aria-live="polite"><i /><span>{modeLabels[view.mode][0]}</span><b>/</b><small>{modeLabels[view.mode][1]}</small></div>
              <button className="crt-control" role="switch" aria-checked={crt} aria-label="CRT 扫描线滤镜" onClick={() => { setCrt(!crt); saveSetting('crt', !crt ? 'on' : 'off'); sound.play('select'); }} title="切换复古显示器扫描线"><span>CRT</span><i className={crt ? 'switch-on' : ''}><b /></i></button>
            </div>
            <div className="touch-console">
              <div className="d-pad" aria-label="触屏方向键">
                {(['up', 'left', 'right', 'down'] as Direction[]).map(dir => <button key={dir} className={`d-key d-${dir} ${heldKeys.has(dir) ? 'pressed' : ''}`} aria-label={{ up: '向上移动', left: '向左移动', right: '向右移动', down: '向下移动' }[dir]} {...touchHandlers(dir)}><PixelIcon name="arrow" size={16} /></button>)}
                <span className="d-center" />
              </div>
              <button className="touch-start" onClick={action}><span />{view.mode === 'playing' ? 'PAUSE' : 'START'}</button>
              <div className="fire-control"><button className={`fire-key ${heldKeys.has('fire') ? 'pressed' : ''}`} aria-label="开火" {...touchHandlers('fire')}>A</button><span>FIRE / 开火</span></div>
            </div>
          </section>

          <aside className="command-panel" aria-labelledby="command-title">
            <div className="command-heading flex items-center justify-between"><div className="flex items-center"><PixelIcon name="panel" size={19} /><h2 id="command-title">指挥面板</h2></div><span>CONTROL PANEL</span></div>
            <div className="command-body">
              <section className="score-display" aria-label="当前得分">
                <div className="score-caption flex items-center justify-between"><span>当前得分</span><small>SCORE</small></div>
                <div className="score-number" data-testid="score">{pad(view.score, 6)}</div>
                <span className="lcd-corner lcd-top" /><span className="lcd-corner lcd-bottom" />
              </section>
              <div className="player-stats">
                <div className="stage-stat"><div className="stat-caption">关卡 <small>STAGE</small></div><div className="stage-value"><PixelIcon name="flag" size={22} /><b>{pad(view.stage)}</b></div></div>
                <div className="lives-stat"><div className="stat-caption">生命 <small>LIVES</small></div><div className="lives-value" aria-label={`剩余 ${view.lives} 条生命`}>{Array.from({ length: view.maxLives }, (_, i) => <PixelIcon key={i} name="tank" size={25} className={i >= view.lives ? 'empty-tank' : ''} />)}</div></div>
              </div>
              <div className="combat-stats">
                <div className="fire-stat" aria-label={`火力等级 ${view.fireLevel}/${view.maxFireLevel}`}>
                  <div className="stat-caption">火力 <small>FIRE</small></div>
                  <div className="fire-value">{Array.from({ length: view.maxFireLevel }, (_, i) => <i key={i} className={`fire-pip ${i < view.fireLevel ? 'on' : ''}`} />)}</div>
                </div>
                <div className={`base-status ${view.baseAlert ? 'alert' : ''}`} aria-label={`基地耐久 ${view.baseDurability}/${view.baseMaxDurability}`}>
                  <div className="stat-caption">基地 <small>BASE</small></div>
                  <div className="base-value">{Array.from({ length: view.baseMaxDurability }, (_, i) => <PixelIcon key={i} name="shield" size={22} className={`base-pip ${i < view.baseDurability ? '' : 'empty'}`} />)}</div>
                </div>
              </div>
              <section className="enemy-reserve" aria-label={`敌军剩余 ${view.remaining} 辆`}>
                <div className="enemy-caption"><div className="stat-caption">敌军剩余 <small>ENEMY</small></div><span><b>{pad(view.remaining)}</b><i>/</i>{pad(view.total)}</span></div>
                <div className="enemy-grid">{Array.from({ length: view.total }, (_, i) => <PixelIcon key={i} name="enemy" size={17} className={i >= view.remaining ? 'empty-tank' : ''} />)}</div>
                <div className="next-wave" aria-label={waveLabel(view.nextWave)}>
                  <span className="next-wave-label">下一波 <small>NEXT</small></span>
                  <div className="next-wave-grid">
                    {view.nextWave.length === 0
                      ? <span className="next-wave-empty">无敌军增援</span>
                      : view.nextWave.map((item, i) => <PixelIcon key={i} name="enemy" size={16} className={`${item.color === 'silver' ? 'is-silver' : ''} ${item.role === 'assault' ? 'is-assault' : ''}`} />)}
                  </div>
                </div>
              </section>
              <section className="control-guide" aria-labelledby="controls-title">
                <div className="guide-heading"><div><PixelIcon name="keyboard" size={19} /><h3 id="controls-title">操作指南</h3></div><small>CONTROLS</small></div>
                <p id="play-instructions" className="sr-only">按回车开始游戏。WASD 或方向键移动，长按空格射击，P 键暂停或继续，R 键重新开始。</p>
                <div className="key-row"><div className="movement-keys">{(['W', 'A', 'S', 'D'] as const).map((key, i) => <kbd key={key} className={heldKeys.has(['up', 'left', 'down', 'right'][i]) ? 'pressed' : ''}>{key}</kbd>)}<span className="arrow-alternative">/ 方向键</span></div><span>移动</span></div>
                <div className="key-row"><kbd className={`space-key ${heldKeys.has('fire') ? 'pressed' : ''}`}>SPACE</kbd><span>射击</span></div>
                <div className="key-row"><kbd className={view.mode === 'paused' ? 'pressed' : ''}>P</kbd><span>暂停 / 继续</span></div>
              </section>
              <div className="action-row"><button className={`arcade-button main-action ${view.mode === 'playing' ? 'pause-action' : ''}`} onClick={action} disabled={view.mode === 'supply'}><PixelIcon name={view.mode === 'playing' ? 'pause' : 'play'} size={18} /><span>{actionLabels[view.mode]}</span><PixelIcon name="enter" className="action-enter" size={17} /></button><button className="reset-button" onClick={askReset} aria-label="重新开始游戏" title="重新开始 (R)"><PixelIcon name="reset" size={20} /></button></div>
            </div>
          </aside>
        </div>

        <section className="mission-strip" aria-label="任务与战场图例">
          <div className="mission-copy"><PixelIcon name="crosshair" size={20} /><strong>作战目标</strong><span className="mission-divider" /><p>保卫鹰徽基地，消灭所有敌方坦克。</p></div>
          <div className="map-legend"><span><PixelIcon name="tank" size={18} className="gold-tank" />玩家</span><span><PixelIcon name="enemy" size={18} className="red-tank" />敌军</span><span><PixelIcon name="shield" size={18} />基地</span></div>
        </section>
      </main>

      <footer className="page-width system-footer"><div><span className="footer-chip"><PixelIcon name="chip" size={15} /></span>PIXEL ARCADE SYSTEM <span className="footer-version">/ VER. 2.0</span></div><span className="footer-edition">FAMILY COMPUTER <b>/</b> 8-BIT EDITION <i className="footer-stripes" /></span></footer>

      <dialog ref={dialogRef} className="reset-dialog" onCancel={e => { e.preventDefault(); cancelReset(); }} onClick={e => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) cancelReset(); } }} aria-labelledby="reset-title" aria-describedby="reset-description">
        <div className="dialog-heading"><span><PixelIcon name="reset" size={16} /> SYSTEM RESET</span><button onClick={cancelReset} aria-label="关闭确认窗口"><PixelIcon name="close" size={15} /></button></div>
        <div className="dialog-body"><div className="dialog-eyebrow">CARTRIDGE NO. 001</div><h2 id="reset-title">重新开始战斗？</h2><p id="reset-description">当前进度将被重置，最高纪录会保留。</p><div className="dialog-actions"><button className="secondary-button" onClick={cancelReset} autoFocus>取消</button><button className="arcade-button" onClick={confirmReset}><PixelIcon name="play" size={15} />重新开始</button></div></div>
      </dialog>
    </div>
  );
}
