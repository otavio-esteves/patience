const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

const url = pathToFileURL(resolve(__dirname, '../index.html')).href;
let browser;

before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
});
after(async () => browser.close());

async function open(t, setup) {
  const context = await browser.newContext({ reducedMotion: 'reduce', hasTouch: true });
  t.after(() => context.close());
  const errors = [];
  context.on('page', page => page.on('pageerror', error => errors.push(error)));
  t.after(() => assert.deepEqual(errors, []));
  if (setup) await context.addInitScript(setup);
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => localStorage.getItem('patience.v1'));
  return page;
}

async function saved(page, moves) {
  await page.waitForFunction(count =>
    JSON.parse(localStorage.getItem('patience.v1')).game.moves === count, moves);
  return page.evaluate(() => JSON.parse(localStorage.getItem('patience.v1')));
}

async function setColumns(page, columns) {
  await page.evaluate(columns => {
    const data = JSON.parse(localStorage.getItem('patience.v1'));
    const cards = new Map(data.game.piles.flat().map(card => [card.id, card]));
    data.game.piles = Array.from({ length: 13 }, () => []);
    columns.forEach((ids, index) => {
      data.game.piles[index + 6] = ids.map(id => {
        const card = cards.get(id);
        cards.delete(id);
        return { ...card, up: true };
      });
    });
    data.game.piles[0] = [...cards.values()].map(card => ({ ...card, up: false }));
    localStorage.setItem('patience.v1', JSON.stringify(data));
  }, columns);
  await page.reload();
}

async function nearVictory(page, draw, seconds, moves) {
  await page.evaluate(({ draw, seconds, moves }) => {
    const data = JSON.parse(localStorage.getItem('patience.v1'));
    const cards = data.game.piles.flat().sort((a, b) => a.id - b.id);
    const piles = Array.from({ length: 13 }, () => []);
    for (const card of cards) {
      card.up = true;
      piles[card.rank === 13 ? 6 + card.suit : 2 + card.suit].push(card);
    }
    data.game = { piles, draw, moves: moves - 4 };
    data.elapsed = seconds * 1000;
    data.history = [];
    localStorage.setItem('patience.v1', JSON.stringify(data));
  }, { draw, seconds, moves });
  await page.reload();
}

test('recordes de tempo e jogadas são independentes, persistem e respeitam o modo', async t => {
  const page = await open(t, () => { performance.now = () => 0; });
  const message = page.locator('#recordMessage');
  for (const [seconds, moves, expected] of [
    [90, 120, 'Novos recordes de tempo e de jogadas!'],
    [80, 130, 'Novo recorde de tempo!'],
    [95, 110, 'Novo recorde de jogadas!'],
    [80, 110, null],
    [100, 140, null]
  ]) {
    await nearVictory(page, 1, seconds, moves);
    await page.locator('#finish').tap();
    await saved(page, moves);
    assert.equal(await message.isVisible(), Boolean(expected));
    if (expected) assert.equal(await message.textContent(), expected);
  }
  await page.locator('#again').tap();
  assert.equal(await page.locator('#records').textContent(), 'Recordes · 01:20 · 110 jogadas');
  await page.locator('[data-draw="3"]').tap();
  assert.ok(await page.locator('#records').isHidden());
  await page.locator('#cancel').tap();
  await nearVictory(page, 3, 150, 180);
  await page.locator('#finish').tap();
  assert.equal(await message.textContent(), 'Novos recordes de tempo e de jogadas!');
  await page.locator('#review').tap();
  await page.locator('#undo').tap();
  await page.locator('[data-id="51"]').tap();
  assert.ok(await page.locator('#victory').isVisible());
  assert.ok(await message.isHidden());
  await page.reload();
  await page.locator('#new').tap();
  assert.equal(await page.locator('#records').textContent(), 'Recordes · 02:30 · 180 jogadas');
  await page.locator('[data-draw="1"]').tap();
  assert.equal(await page.locator('#records').textContent(), 'Recordes · 01:20 · 110 jogadas');
});

test('uma falha ao salvar os recordes avisa na vitória e permite gravá-los na próxima', async t => {
  const page = await open(t, () => { performance.now = () => 0; });
  await nearVictory(page, 1, 90, 120);
  await page.evaluate(() => {
    window.writeRecord = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('patience.records.')) throw new DOMException('Quota', 'QuotaExceededError');
      window.writeRecord.call(this, key, value);
    };
  });
  await page.locator('#finish').tap();
  assert.ok(await page.locator('#recordError').isVisible());
  await saved(page, 120);
  await page.locator('#review').tap();
  await page.locator('#undo').tap();
  await saved(page, 119);
  await page.evaluate(() => { Storage.prototype.setItem = window.writeRecord; });
  await page.locator('[data-id="51"]').tap();
  assert.ok(await page.locator('#recordMessage').isHidden());
  assert.ok(await page.locator('#recordError').isHidden());
  await page.locator('#again').tap();
  assert.equal(await page.locator('#records').textContent(), 'Recordes · 01:30 · 120 jogadas');
});

test('a cor da mesa persiste com o tema e o modo escuro e pode voltar ao padrão', async t => {
  const page = await open(t);
  await page.locator('#openThemes').tap();
  await page.locator('[data-choice="menta"]').tap();
  await page.locator('#openThemes').tap();
  await page.locator('#darkMode').tap();
  const table = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const original = await table();
  await page.locator('[data-palette="azul"]').tap();
  const blue = await table();
  assert.notEqual(blue, original);
  await page.reload();
  assert.equal(await table(), blue);
  await page.locator('#openThemes').tap();
  assert.equal(await page.locator('[data-palette][aria-pressed="true"]').textContent(), 'Azul');
  assert.equal(await page.locator('[data-choice][aria-pressed="true"]').getAttribute('data-choice'), 'menta');
  assert.equal(await page.locator('#darkMode').getAttribute('aria-checked'), 'true');
  await page.locator('[data-palette="padrao"]').tap();
  assert.equal(await table(), original);
  await page.reload();
  assert.equal(await table(), original);
});

test('outra aba acompanha a partida e seu fechamento preserva o progresso', async t => {
  const page = await open(t);
  const other = await page.context().newPage();
  await other.goto(url);
  await page.locator('.stock').tap();
  await other.waitForFunction(() => document.querySelector('#moves').textContent === '1 jogada');
  await other.close();
  await page.reload();
  assert.equal(await page.locator('#moves').textContent(), '1 jogada');
  await page.locator('#undo').tap();
  assert.equal((await saved(page, 0)).elapsed, 0);
  await page.waitForTimeout(1100);
  assert.equal(await page.locator('#time').textContent(), '00:00');
});

test('fechar a aba salva a jogada mesmo com a gravação aguardando o bloqueio', async t => {
  const page = await open(t);
  const other = await page.context().newPage();
  await other.goto(url);
  await other.evaluate(() => {
    navigator.locks.request('patience.v1', () => new Promise(resolve => {
      window.releaseSave = resolve;
    }));
  });
  await other.waitForFunction(() => window.releaseSave);
  await page.locator('.stock').tap();
  await page.locator('#saveStatus').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#moves').textContent(), '1 jogada');
  await page.close();
  await other.evaluate(() => window.releaseSave());
  const restored = await saved(other, 1);
  assert.equal(restored.history.length, 1);
  await other.reload();
  assert.equal(await other.locator('#moves').textContent(), '1 jogada');
});

test('a falha de gravação não apaga a dica e o relógio recupera a jogada', async t => {
  const page = await open(t);
  await setColumns(page, [[0], [14]]);
  await page.evaluate(() => {
    window.writeSave = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('Quota', 'QuotaExceededError'); };
  });
  await page.locator('.stock').tap();
  await page.locator('#saveStatus').waitFor({ state: 'visible' });
  await page.locator('#hint').tap();
  await page.waitForFunction(() => document.querySelector('#time').textContent !== '00:00');
  assert.match(await page.locator('#notice').textContent(), /Mova a carta/);
  assert.ok(await page.locator('#saveStatus').isVisible());
  await page.evaluate(() => { Storage.prototype.setItem = window.writeSave; });
  await page.locator('#saveStatus').waitFor({ state: 'hidden' });
  assert.equal((await saved(page, 1)).history.length, 1);
});

test('o relógio conserva o tempo entre jogadas ao recarregar a página', async t => {
  const page = await open(t);
  await page.locator('.stock').tap();
  const first = await saved(page, 1);
  await page.waitForFunction(() => document.querySelector('#time').textContent !== '00:00');
  await page.reload();
  const restored = await saved(page, 1);
  assert.ok(restored.elapsed >= 1000);
  assert.equal(restored.revision, first.revision);
  assert.deepEqual(restored.history, first.history);
  assert.notEqual(await page.locator('#time').textContent(), '00:00');
});

test('uma aba desatualizada não substitui um novo jogo', async t => {
  const page = await open(t);
  const old = await page.context().newPage();
  // Simula uma aba que ainda não processou o evento de armazenamento.
  await old.addInitScript(() => {
    window.addEventListener('storage', event => event.stopImmediatePropagation());
  });
  await old.goto(url);
  await page.locator('#new').tap();
  await page.locator('[data-draw="3"]').tap();
  await page.locator('#deal').tap();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('patience.v1')).game.draw === 3);
  const current = await saved(page, 0);
  await old.locator('.stock').tap();
  await old.waitForFunction(() => document.querySelector('#mode').textContent === 'Difícil');
  await old.close();
  assert.deepEqual((await saved(page, 0)).game, current.game);
});

test('a compra de três cartas, a reciclagem e o histórico sobrevivem à recarga', async t => {
  const page = await open(t, () => {
    delete Array.prototype.at;
    delete window.structuredClone;
  });
  await page.locator('#new').tap();
  await page.locator('[data-draw="3"]').tap();
  await page.locator('#deal').tap();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('patience.v1')).game.draw === 3);
  const initial = (await saved(page, 0)).game.piles[0];
  for (let i = 0; i < 8; i++) await page.locator('.stock').tap();
  const discard = (await saved(page, 8)).game.piles[1];
  assert.deepEqual(discard.map(card => card.id), initial.map(card => card.id).reverse());
  await page.locator('.stock').tap();
  assert.deepEqual((await saved(page, 9)).game.piles[0], initial);
  await page.reload();
  await page.locator('#undo').tap();
  assert.deepEqual((await saved(page, 8)).game.piles[1], discard);
});

test('dados incompletos preservam a mesa, cartas inválidas iniciam outra partida', async t => {
  const page = await open(t, () => {
    // A partida volta a contar na recarga. Fixe o relógio para testar o valor restaurado.
    performance.now = () => 0;
  });
  await page.locator('.stock').tap();
  const original = await saved(page, 1);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('patience.v1'));
    delete data.history;
    delete data.elapsed;
    delete data.revision;
    localStorage.setItem('patience.v1', JSON.stringify(data));
  });
  await page.reload();
  assert.equal(await page.locator('#moves').textContent(), '1 jogada');
  assert.equal(await page.locator('#time').textContent(), '00:00');
  assert.ok(await page.locator('#undo').isDisabled());
  await page.locator('.stock').tap();
  const next = await saved(page, 2);
  assert.deepEqual(next.history, [original.game]);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('patience.v1'));
    data.history[0].piles[6][0].rank = 0;
    localStorage.setItem('patience.v1', JSON.stringify(data));
  });
  await page.reload();
  assert.ok(await page.locator('#undo').isDisabled());
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('patience.v1'));
    data.game.piles[6][0].id = data.game.piles[7][0].id;
    localStorage.setItem('patience.v1', JSON.stringify(data));
  });
  await page.reload();
  assert.equal(await page.locator('#moves').textContent(), '0 jogadas');
  assert.match(await page.locator('#notice').textContent(), /inválida/);
  assert.equal((await saved(page, 0)).game.piles.flat().length, 52);
});

test('um navegador sem suporte a diálogos exibe uma instrução de atualização', async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.addInitScript(() => { delete HTMLDialogElement.prototype.showModal; });
  await page.goto(url);
  assert.match(await page.locator('[role="alert"]').textContent(), /Atualize/);
});

test('a jogada pelo teclado mantém o foco ao mover e desfazer', async t => {
  const page = await open(t);
  await setColumns(page, [[0], [14]]);
  await page.locator('[data-id="0"]').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal((await saved(page, 1)).game.piles[7].length, 2);
  assert.equal(await page.locator('#board :focus').getAttribute('data-id'), '0');
  await page.keyboard.press('Control+z');
  assert.equal((await saved(page, 0)).game.piles[6][0].id, 0);
  assert.equal(await page.locator('#board :focus').getAttribute('data-id'), '0');
});

test('um destino inválido pelo teclado não move a carta do destino', async t => {
  const page = await open(t);
  await setColumns(page, [[0], [13], [14]]);
  await page.locator('[data-id="0"]').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#moves').textContent(), '0 jogadas');
  assert.match(await page.locator('#notice').textContent(), /Destino inválido/);
  assert.equal(await page.locator('#board :focus').getAttribute('data-id'), '13');
});

test('desfazer a primeira compra devolve o foco ao monte', async t => {
  const page = await open(t);
  await page.locator('.stock').tap();
  await page.locator('.waste .card').focus();
  await page.keyboard.press('Control+z');
  assert.ok(await page.locator('.stock:focus').isVisible());
  await page.keyboard.press('Enter');
  assert.equal((await saved(page, 1)).game.piles[1].length, 1);
});

test('a dica evita devolver a dama ao rei anterior mesmo depois de recarregar', async t => {
  const page = await open(t);
  await setColumns(page, [[12], [38, 24]]);
  await page.locator('#hint').tap();
  assert.ok(await page.locator('[data-id="24"].marked').isVisible());
  await page.locator('[data-id="24"]').tap();
  await saved(page, 1);
  await page.reload();
  await page.locator('#hint').tap();
  assert.ok(await page.locator('.stock.target').isVisible());
  assert.match(await page.locator('#notice').textContent(), /Vire a próxima carta/);
});

test('deslizar sobre o monte não compra cartas e cada toque compra uma só', async t => {
  const page = await open(t);
  const stock = page.locator('.stock');
  const { x, y } = await stock.boundingBox();
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: x + 15, y: y + 15 }]
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: x + 15, y: y + 150 }]
  });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(await page.locator('#moves').textContent(), '0 jogadas');
  await stock.tap();
  assert.equal(await page.locator('#moves').textContent(), '1 jogada');
  await stock.click();
  assert.equal(await page.locator('#moves').textContent(), '2 jogadas');
});

test('um clique sem ponteiro ativa o monte e permite escolher origem e destino', async t => {
  const page = await open(t);
  await setColumns(page, [[0], [14]]);
  await page.locator('.stock').dispatchEvent('click');
  assert.equal(await page.locator('#moves').textContent(), '1 jogada');
  await page.locator('[data-id="0"]').dispatchEvent('click');
  await page.locator('[data-id="14"]').dispatchEvent('click');
  assert.equal((await saved(page, 2)).game.piles[7][1].id, 0);
});

test('uma coluna longa permite rolar sobre cartas sem jogada e mantém o rodapé abaixo', async t => {
  const page = await open(t);
  await page.setViewportSize({ width: 360, height: 540 });
  await setColumns(page, [[12, 24, 10, 22, 8, 20, 6, 18, 4, 16, 2, 14, 0]]);
  const last = page.locator('[data-id="0"]');
  const footer = page.locator('footer');
  const card = await last.boundingBox();
  assert.ok(card.y + card.height <= (await footer.boundingBox()).y);
  const session = await page.context().newCDPSession(page);
  const x = card.x + card.width / 2;
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x, y: card.y - 10 }]
  });
  for (let dy = 30; dy <= 180; dy += 30) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x, y: card.y - 10 - dy }]
    });
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForFunction(() => scrollY > 0);
  assert.ok((await footer.boundingBox()).y < 540);
  assert.equal(await page.locator('#moves').textContent(), '0 jogadas');
});

test('em paisagem a distribuição inicial e os quatro controles cabem na tela', async t => {
  const page = await open(t);
  for (const [width, height] of [[640, 320], [667, 375], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--table-height') ===
      innerHeight - document.querySelector('header').offsetHeight - document.querySelector('footer').offsetHeight + 'px');
    const footer = await page.locator('footer').boundingBox();
    assert.ok(Math.round(footer.y + footer.height) <= height);
    assert.ok(await page.locator('footer button').evaluateAll(buttons =>
      buttons.every(button => button.scrollWidth <= button.clientWidth)));
    assert.ok(await page.locator('.column .card').evaluateAll(cards =>
      cards.every(card => card.getBoundingClientRect().bottom <= document.querySelector('footer').getBoundingClientRect().top)));
  }
});

test('a dica deixa a última carta visível e destaca a base vazia inteira no Mar', async t => {
  const page = await open(t);
  await page.setViewportSize({ width: 360, height: 640 });
  await setColumns(page, [[12, 24, 10, 22, 8, 20, 6, 18, 4, 16, 2, 14, 0]]);
  await page.locator('#hint').tap();
  assert.ok(await page.locator('.foundation.target[data-pile="2"]').isVisible());
  const card = await page.locator('[data-id="0"].marked').boundingBox();
  const notice = await page.locator('#notice').boundingBox();
  assert.ok(card.y + card.height <= notice.y);
  assert.ok(notice.y + notice.height <= (await page.locator('footer').boundingBox()).y);
});

test('a dica deixa o botão de conclusão livre e o menu usa as cartas do tema ativo', async t => {
  const page = await open(t);
  await page.setViewportSize({ width: 360, height: 640 });
  await nearVictory(page, 1, 90, 120);
  await page.locator('#openThemes').tap();
  await page.locator('[data-choice="classico"]').tap();
  await page.locator('#hint').tap();
  const finish = await page.locator('#finish').boundingBox();
  const notice = await page.locator('#notice').boundingBox();
  assert.ok(finish.y + finish.height <= notice.y);
  await page.locator('#new').tap();
  assert.equal(await page.locator('#menu .classic-face').count(), 2);
});

test('a navegação por Tab mantém a última carta acima do rodapé', async t => {
  const page = await open(t);
  await page.setViewportSize({ width: 360, height: 540 });
  await setColumns(page, [[12, 24, 10, 22, 8, 20, 6, 18, 4, 16, 2, 14, 0]]);
  await page.locator('[data-id="14"]').focus();
  await page.keyboard.press('Tab');
  const focused = page.locator('#board :focus');
  assert.equal(await focused.getAttribute('data-id'), '0');
  const card = await focused.boundingBox();
  const footer = await page.locator('footer').boundingBox();
  assert.ok(card.y >= 0 && card.y + card.height <= footer.y);
});
