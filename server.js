const express = require('express');
const http = require('http');
const { Server } = require('socket.io');


const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.static('public'));

let players = {};
let playerOrder = [];
let currentIdx = 0;
let drawPile = [];
let pile = [];
let gameStarted = false;
let swapPhase = false;
let swapsDone = {};




function createDeck() {
  const suits = ['♠', '♥', '♦', '♣'];
  const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  return suits.flatMap(suit => ranks.map(rank => rank + suit));
}

function shuffle(deck) {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function rankValue(card) {
  const rank = card.slice(0, -1); // Remove suit
  const map = {
    'J': 11,
    'Q': 12,
    'K': 13,
    'A': 14
  };
  return map[rank] || parseInt(rank, 10);
}

function topOfPile(pile) {
  if (!Array.isArray(state.pile) || state.pile.length === 0) return null;
  return pile[state.pile.length - 1];
}

function validPlay(card, pile) {
  const topCard = topOfPile(pile);

  // If pile is empty → any card can be played
  if (!topCard) return true;

  const rank = card.slice(0, -1);
  const topRank = topCard.slice(0, -1);

  // Special card rules
  if (['2', '3', '10'].includes(rank)) return true; // Wilds
  if (topRank === '2') return true; // Can play anything after a 2

  // Normal rule: must be >= top card
  return rankValue(card) >= rankValue(topCard);
}

function checkBurn(pile) {
  if (!Array.isArray(state.pile) || state.pile.length < 4) return false;
  const lastFourRanks = state.pile.slice(-4).map(c => c.slice(0, -1));
  return new Set(lastFourRanks).size === 1; // All same rank
}

function deal() {
  drawPile = shuffle(createDeck());
  playerOrder = Object.keys(players);
  playerOrder.forEach(id => {
    players[id].hand = drawPile.splice(0, 3);
    players[id].top = drawPile.splice(0, 3);
    players[id].bottom = drawPile.splice(0, 3);
    swapsDone[id] = false;
  });
  pile = [];
  currentIdx = 0;
  gameStarted = false;
  swapPhase = true;
}

function topOfPile() {
  return pile.length ? pile[pile.length - 1] : null;
}

function rankValue(card) {
  const r = card.slice(0, -1);
  if (r === 'A') return 14;
  if (r === 'K') return 13;
  if (r === 'Q') return 12;
  if (r === 'J') return 11;
  if (r === '10') return 10;
  return parseInt(r);
}

function validPlay(card) {
  const top = topOfPile();
  if (!top) return true;
  const rank = card.slice(0, -1);
  const topRank = top.slice(0, -1);
  if (['2', '3', '10'].includes(rank)) return true;
  if (topRank === '2') return true;
  return rankValue(card) >= rankValue(top);
}

function checkBurn() {
  if (pile.length >= 4) {
    const last4 = pile.slice(-4).map(c => c.slice(0, -1));
    if (new Set(last4).size === 1) return true;
  }
  return false;
}

function getAvailableCards(player) {
  if (!player) return [];
  if (player.hand.length) return player.hand;
  if (player.top.length) return player.top;
  return player.bottom;
}

function nextTurn() {
  currentIdx = (currentIdx + 1) % playerOrder.length;
}


function autoPickupIfNoMove() {
  const currentId = playerOrder[currentIdx];
  const player = players[currentId];
  if (!player) {
    nextTurn();
    return;
  }
  const cards = getAvailableCards(player);
  const playable = cards.filter(validPlay);
  if (playable.length === 0) {
    player.hand.push(...pile);
    pile = [];
    nextTurn();
  }
}

function broadcast() {
  autoPickupIfNoMove();
  io.emit('state', {
    players,
    pile,
    current: playerOrder[currentIdx],
    drawPileCount: drawPile.length,
    gameStarted
  });
}

io.on('connection', sock => {
  console.log(`Player connected: ${sock.id}`);
  players[sock.id] = { hand: [], top: [], bottom: [], ready: false };
  io.emit('players', Object.keys(players));

  sock.on('swap', ({ handIdx, topIdx }) => {
    if (!swapPhase || !players[sock.id]) return;
    const player = players[sock.id];
    if (handIdx < 0 || handIdx >= player.hand.length || topIdx < 0 || topIdx >= player.top.length) return;
    const temp = player.hand[handIdx];
    player.hand[handIdx] = player.top[topIdx];
    player.top[topIdx] = temp;
    io.to(sock.id).emit('message', `Swapped ${player.hand[handIdx]} with ${player.top[topIdx]}`);
    broadcast();
  });

  sock.on('ready', () => {
    players[sock.id].ready = true;
    if (!gameStarted && Object.values(players).filter(p => p.ready).length >= 2) {
      deal();
    }

    sock.on('playMultiple', ({ source, indices }) => {
      const id = sock.id;
      if (!gameStarted || playerOrder[currentIdx] !== id) return;
      const player = players[id];
      if (!player || !player[source]) return;
      indices = indices.slice().sort((a, b) => b - a);
      if (indices.some(idx => idx >= player[source].length)) return;
      const cards = indices.map(idx => player[source][idx]);
      const rank = cards[0].slice(0, -1);
      if (!cards.every(c => c.slice(0, -1) === rank)) return;
      const specialRanks = ['2', '3', '10'];
      const topCard = topOfPile();
      const topRank = topCard ? topCard.slice(0, -1) : null;
      const topRankValue = topCard ? rankValue(topCard) : 0;
      const cardRank = cards[0].slice(0, -1);
      const cardRankValue = rankValue(cards[0]);
      if (cards.some(c => specialRanks.includes(c.slice(0, -1)))) return;
      if (topCard && cardRankValue < topRankValue) return;
      if (!cards.every(c => c.slice(0, -1) === cardRank)) return;
      if (!cards.every(c => validPlay(c))) return;
      indices.forEach(idx => player[source].splice(idx, 1));
      pile.push(...cards);
      if (rank === '10' || checkBurn()) {
        pile = [];
      }
      while (player.hand.length < 3 && drawPile.length) {
        player.hand.push(drawPile.pop());
      }
      if (player.hand.length === 0 && player.top.length === 0 && player.bottom.length === 0) {
        gameStarted = false;
        io.emit('message', `${id} wins!`);
        return broadcast();
      }
      nextTurn();
      broadcast();
    });

    broadcast();
  });

  const rankOrder = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];

  function getRank(card) {
    return card.slice(0, card.length - 1);
  }

  function canBeatCard(card1, card2) {
    const rank1 = getRank(card1);
    const rank2 = getRank(card2);
    if (rank2 === '2') return true;
    const index1 = rankOrder.indexOf(rank1);
    const index2 = rankOrder.indexOf(rank2);
    return index1 >= index2;

    
  }

  function validPlay(card) {
    const top = topOfPile();
    if (!top) return true;
    const rank = card.slice(0, -1);
    const topRank = top.slice(0, -1);
    if (['2', '10', '3'].includes(rank)) return true;
    return rankValue(card) >= rankValue(top);
  }

  function hasWon(player) {
    return player.hand.length === 0 && player.top.length === 0 && player.bottom.length === 0;
  }

  sock.on('play', ({ source, idx, action }) => {
    const id = sock.id;
    if (!gameStarted || playerOrder[currentIdx] !== id) return;
    const player = players[id];
    if (!player || !player[source] || idx >= player[source].length) return;
    const selected = player[source][idx];
    const rank = selected.slice(0, -1);
    const availableCards = getAvailableCards(player);
    const playableCards = availableCards.filter(validPlay);
    if (source !== 'bottom' && (!validPlay(selected) || !playableCards.includes(selected))) {
      io.to(id).emit('message', 'Invalid move: cannot play that card now.');
      return;
    }
    if (source === 'bottom') {
      const topCard = topOfPile();
      const canPlay = !topCard || canBeatCard(selected, topCard);
      if (!canPlay) {
        io.to(id).emit('highlightWrongBottomCard', { card: selected });
        player.bottom.splice(idx, 1);
        player.hand.push(selected);
        player.hand.push(...pile);
        pile = [];
        io.to(id).emit('message', 'You couldn\'t beat the pile. You pick it up.');
        nextTurn();
        return broadcast();
      }
    }
    player[source].splice(idx, 1);
    if (rank === '3') {
      if (action === 'blowup') {
        pile.push(selected);
        pile = [];
        io.to(id).emit('message', 'You blew up the pile with a 3! Play another card.');
        while (player.hand.length < 3 && drawPile.length) {
          player.hand.push(drawPile.pop());
        }
        return broadcast();
      } else if (action === 'reset') {
        pile.push(selected);
        while (player.hand.length < 3 && drawPile.length) {
          player.hand.push(drawPile.pop());
        }
        nextTurn();
        return broadcast();
      } else {
        player[source].push(selected);
        return;
      }
    }
    pile.push(selected);
    let burned = false;
    if (rank === '10' || checkBurn()) {
      burned = true;
      pile = [];
      const burnReason = rank === '10' ? 'You burned the pile with a 10!' : 'Four of a kind! Pile burned.';
      io.to(id).emit('message', `${burnReason} Play again.`);
      while (player.hand.length < 3 && drawPile.length) {
        player.hand.push(drawPile.pop());
      }
      return broadcast();
    }
    if (burned) {
      while (player.hand.length < 3 && drawPile.length) {
        player.hand.push(drawPile.pop());
      }
      return broadcast();
    }
    while (player.hand.length < 3 && drawPile.length) {
      player.hand.push(drawPile.pop());
    }
    if (hasWon(player)) {
      gameStarted = false;
      io.emit('message', `${id} wins!`);
      return broadcast();
    }
    nextTurn();
    broadcast();
  });

  sock.on('doneSwapping', () => {
    if (!swapPhase) return;
    swapsDone[sock.id] = true;
    if (Object.values(swapsDone).every(Boolean)) {
      swapPhase = false;
      gameStarted = true;
      broadcast();
    } else {
      io.to(sock.id).emit('message', 'Waiting for others to finish swapping...');
    }
  });

  sock.on('disconnect', () => {
    console.log(`Player disconnected: ${sock.id}`);
    delete players[sock.id];
    playerOrder = playerOrder.filter(id => id !== sock.id);
    broadcast();
  });
});

server.listen(PORT, () => {
  console.log(`Server running on port${PORT}`);
});
