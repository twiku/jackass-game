const sock = io();
let me;

let previousOpponentHandCount = null;

const areas = {
  players: document.getElementById('playersArea'),
  hand: document.getElementById('hand'),
  top: document.getElementById('top'),
  bottom: document.getElementById('bottom'),
  pile: document.getElementById('pile'),
  message: document.getElementById('message'),
  ready: document.getElementById('readyBtn'),
  playSelectedBtn: null,
};


const actionButtonsContainer = document.createElement('div');
actionButtonsContainer.id = 'action-buttons';
document.body.appendChild(actionButtonsContainer);

const opponentsArea = document.getElementById('opponentsArea');

let selectedCards = [];
let currentState = null;

areas.playSelectedBtn = document.createElement('button');
areas.playSelectedBtn.textContent = 'Play Selected Cards';
areas.playSelectedBtn.style.display = 'none';
areas.playSelectedBtn.onclick = () => playSelected();
actionButtonsContainer.appendChild(areas.playSelectedBtn);

const swapBtn = document.createElement('button');
swapBtn.textContent = 'Swap Selected';
swapBtn.style.display = 'none';
swapBtn.onclick = () => {
  const handCard = selectedCards.find(c => c.source === 'hand');
  const topCard = selectedCards.find(c => c.source === 'top');
  if (!handCard || !topCard) {
    alert('Select one card from hand and one from top to swap.');
    return;
  }
  sock.emit('swap', { handIdx: handCard.idx, topIdx: topCard.idx });
  selectedCards = [];
  renderAll();
  updateButtons();
};
actionButtonsContainer.appendChild(swapBtn);

const doneSwapBtn = document.createElement('button');
doneSwapBtn.textContent = 'Done Swapping';
doneSwapBtn.style.display = 'none';
doneSwapBtn.onclick = () => {
  sock.emit('doneSwapping');
  doneSwapBtn.disabled = true;
};
actionButtonsContainer.appendChild(doneSwapBtn);

function render(container, arr, source, playable) {
  container.innerHTML = '';
  arr.forEach((card, i) => {
    const d = document.createElement('div');
    d.className = 'card';
    d.textContent = card;
    if (playable) {
      d.onclick = () => toggleSelectCard(source, i, card);
    }
    if (selectedCards.some(c => c.source === source && c.idx === i)) {
      d.style.border = '3px solid #0a0';
    } else {
      d.style.border = 'none';
    }
    container.appendChild(d);
  });
}

function dealCardsAnimation(targetSelector, cardCount) {
  const target = document.querySelector(targetSelector);
  if (!target) return;

  // Clear hand first
  target.innerHTML = '';

  for (let i = 0; i < cardCount; i++) {
      const card = document.createElement('div');
      card.classList.add('card', 'face-down'); // Start as face-down
      card.textContent = ''; // No value yet
      card.style.opacity = 0;

      target.appendChild(card);

      // Delay each card's animation for a "dealing" effect
      setTimeout(() => {
          card.style.opacity = 1;
          card.classList.add('animate-slide-shrink');
      }, i * 200); // 200ms between cards
  }
}


function toggleSelectCard(source, idx, card) {
  const isSwapping = !currentState?.gameStarted;
  if (isSwapping) {
    const alreadySelected = selectedCards.find(c => c.source === source);
    if (alreadySelected && alreadySelected.idx === idx) {
      selectedCards = selectedCards.filter(c => !(c.source === source && c.idx === idx));
    } else {
      selectedCards = selectedCards.filter(c => c.source !== source);
      selectedCards.push({ source, idx });
    }
  } else {
    const selectedIndex = selectedCards.findIndex(c => c.source === source && c.idx === idx);
    if (selectedIndex >= 0) {
      selectedCards.splice(selectedIndex, 1);
    } else {
      if (selectedCards.length === 0) {
        selectedCards.push({ source, idx });
      } else {
        const firstCard = getCardBySourceAndIndex(selectedCards[0].source, selectedCards[0].idx);
        if (!firstCard) return;
        if (card.slice(0, -1) === firstCard.slice(0, -1)) {
          selectedCards.push({ source, idx });
        } else {
          selectedCards = [{ source, idx }];
        }
      }
    }
  }
  renderAll();
  updateButtons();
}

function updateButtons() {
  areas.playSelectedBtn.style.display = selectedCards.length > 0 ? 'inline-block' : 'none';
}

function getCardBySourceAndIndex(source, idx) {
  const meData = currentState.players[me] || { hand: [], top: [], bottom: [] };
  if (!meData[source]) return null;
  return meData[source][idx];
}

function askThreeChoice(source, idx) {
  const choice = prompt('You played a 3! Type "reset" to reset pile, or "blowup" to burn pile.', 'blowup');
  if (choice === 'reset' || choice === 'blowup') {
    sock.emit('play', { source, idx, action: choice });
  } else {
    alert('Invalid choice. Play cancelled.');
  }
}

function playSelected() {
  if (selectedCards.length === 0) return;
  const meData = currentState.players[me] || { hand: [], top: [], bottom: [] };
  const cards = selectedCards.map(({ source, idx }) => getCardBySourceAndIndex(source, idx));
  const ranks = cards.map(c => c.slice(0, -1));
  const specialRanks = ['2', '3', '10'];
  const cardRank = ranks[0];
  const cardRankValue = ['J','Q','K','A'].includes(cardRank)
    ? { 'J':11, 'Q':12, 'K':13, 'A':14 }[cardRank]
    : parseInt(cardRank);
  const topCardElem = currentState.pile.length ? currentState.pile[currentState.pile.length - 1] : null;
  let topRankValue = -1;
  if (topCardElem) {
    const topRank = topCardElem.slice(0, -1);
    topRankValue = ['J','Q','K','A'].includes(topRank)
      ? { 'J':11, 'Q':12, 'K':13, 'A':14 }[topRank]
      : parseInt(topRank);
  }
  const isThreeSelected = ranks.includes('3');
  if (isThreeSelected && cards.length > 1) {
    alert('You can only play one 3 at a time.');
    return;
  }
  if (isThreeSelected && cards.length === 1) {
    const cardIndex = selectedCards[0].idx;
    const cardSource = selectedCards[0].source;
    askThreeChoice(cardSource, cardIndex);
    selectedCards = [];
    updateButtons();
    return;
  }
  if (ranks.some(r => ['2','10'].includes(r)) && cards.length > 1) {
    alert('You cannot play multiple special cards at once.');
    return;
  }
  if (cards.length > 1 && !ranks.every(r => r === cardRank)) {
    alert('All cards played must be the same rank.');
    return;
  }
  if (cards.length > 1 && topCardElem && cardRankValue < topRankValue) {
    alert('You can only play multiple cards equal or higher than the top card on the pile.');
    return;
  }
  if (cards.length === 1) {
    sock.emit('play', { source: selectedCards[0].source, idx: selectedCards[0].idx, action: null });
  } else {
    sock.emit('playMultiple', { source: selectedCards[0].source, indices: selectedCards.map(c => c.idx) });
  }
  selectedCards = [];
  updateButtons();
}



function renderOpponents(state) {
  const oppHand = document.getElementById('opponent-hand');
  const oppTop = document.getElementById('opponent-top');
  const oppBottom = document.getElementById('opponent-bottom');
  oppHand.innerHTML = '';
  oppTop.innerHTML = '';
  oppBottom.innerHTML = '';
  Object.entries(state.players).forEach(([id, p]) => {
    if (id === me) return;
    p.hand.forEach(() => {
      const cardDiv = document.createElement('div');
      cardDiv.className = 'card face-down';
      oppHand.appendChild(cardDiv);
    });
    p.top.forEach(card => {
      const cardDiv = document.createElement('div');
      cardDiv.className = 'card';
      cardDiv.textContent = card;
      oppTop.appendChild(cardDiv);
    });
    p.bottom.forEach(() => {
      const cardDiv = document.createElement('div');
      cardDiv.className = 'card face-down-bottom';
      oppBottom.appendChild(cardDiv);
    });
  });
}

sock.on('players', list => {
  me = sock.id;
  areas.players.textContent = `Players: ` + list.map(id => id === me ? `${id} (you)` : id).join(', ');
});

sock.on('state', st => {
  
  const isMyTurnToSwap = !st.gameStarted && st.players && st.players[me];
  if (isMyTurnToSwap) {
    swapBtn.style.display = 'inline-block';
    doneSwapBtn.style.display = 'inline-block';
  } else {
    swapBtn.style.display = 'none';
    doneSwapBtn.style.display = 'none';
  }
  currentState = st;
  me = sock.id;
  const meData = st.players[me] || { hand: [], top: [], bottom: [] };
  const isTurn = st.current === me;
  render(areas.hand, meData.hand, 'hand', isTurn || !st.gameStarted);
  render(areas.top, meData.top, 'top', isTurn || !st.gameStarted);
  render(areas.bottom, meData.bottom.map(() => '?'), 'bottom', isTurn && !meData.hand.length && !meData.top.length);
  areas.pile.innerHTML = '';
  st.pile.forEach((c, index) => {
    const d = document.createElement('div');
    d.className = 'card pile-card';
    d.textContent = c;
    d.style.zIndex = index;
    d.style.position = 'absolute';
    d.style.left = `${index * 2}px`;
    d.style.top = `${index * 2}px`;
    areas.pile.appendChild(d);
  });
  areas.message.textContent = st.gameStarted
    ? isTurn ? 'Your turn' : `Waiting: ${st.current}` : '';
  selectedCards = [];
  updateButtons();
  renderOpponents(st);
  // Detect if opponent picked up
const opponentId = Object.keys(st.players).find(id => id !== me);
if (opponentId) {
  const currentCount = st.players[opponentId].hand.length;
  if (previousOpponentHandCount !== null && currentCount > previousOpponentHandCount) {
    animateOpponentPickup();
  }
  previousOpponentHandCount = currentCount;
}


  adjustHandSize();
});

sock.on('message', msg => {
  areas.message.textContent = msg;
});

sock.on('highlightWrongBottomCard', ({ card }) => {
  const cardElements = document.querySelectorAll('.card');
  cardElements.forEach(cardEl => {
    if (cardEl.textContent.trim() === card) {
      cardEl.classList.add('wrong-highlight');
      setTimeout(() => {
        cardEl.classList.remove('wrong-highlight');
      }, 1000);
    }
  });
});

function adjustHandSize() {
  const handContainer = areas.hand;
  const cards = handContainer.children;
  if (!cards.length) return;

  const availableWidth = window.innerWidth - 20; // keep some padding
  const maxCardWidth = 60;
  const gap = 4;

  // total width at max size
  const fullWidth = cards.length * (maxCardWidth + gap) - gap;

  // Phase 1: Slide to the left until cards reach left edge
  if (fullWidth <= availableWidth) {
    // still fits, just move so left edge is at 0
    const leftOffset = Math.max((availableWidth - fullWidth) / 2, 0);
    handContainer.style.transform = `translateX(-${Math.max(0, (maxCardWidth + gap) * (cards.length - 1) / 2 - leftOffset)}px)`;

    for (const card of cards) {
      card.style.width = `${maxCardWidth}px`;
      card.style.height = `${maxCardWidth * 1.5}px`;
    }
  } else {
    // Phase 2: Shrink to fit both sides
    const newCardWidth = Math.max(20, (availableWidth - (cards.length - 1) * gap) / cards.length);
    const newCardHeight = newCardWidth * 1.5;

    handContainer.style.transform = `translateX(0)`; // fully left
    for (const card of cards) {
      card.style.width = `${newCardWidth}px`;
      card.style.height = `${newCardHeight}px`;
    }
  }
}




function renderAll() {
  if (!currentState) return;
  const meData = currentState.players[me] || { hand: [], top: [], bottom: [] };
  const isTurn = currentState.current === me;
  render(areas.hand, meData.hand, 'hand', isTurn || !currentState.gameStarted);
  render(areas.top, meData.top, 'top', isTurn || !currentState.gameStarted);
  render(areas.bottom, meData.bottom.map(() => '?'), 'bottom', isTurn && !meData.hand.length && !meData.top.length);

  areas.pile.innerHTML = '';
  currentState.pile.forEach(c => {
    const d = document.createElement('div');
    d.className = 'card';
    d.textContent = c;
    areas.pile.appendChild(d);
  });

  updateButtons();
  renderOpponents(currentState);
  
  adjustHandSize();
}

function animateOpponentPickup() {
  const oppHand = document.getElementById('opponent-hand');
  oppHand.classList.remove('animate-slide-shrink'); // reset if already played
  void oppHand.offsetWidth; // force reflow to restart animation
  oppHand.classList.add('animate-slide-shrink');
}

areas.ready.onclick = () => {
  sock.emit('ready');
  areas.ready.disabled = true;
};

// other code ... functions above

window.addEventListener('resize', adjustHandSize);
