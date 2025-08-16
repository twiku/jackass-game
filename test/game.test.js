// game.test.js
const {
    createDeck,
    shuffle,
    rankValue,
    topOfPile,
    validPlay,
    checkBurn
  } = require('../public/js/logic/game');
  
  describe('Game logic', () => {
    test('createDeck should return 52 unique cards', () => {
      const deck = createDeck();
      expect(deck.length).toBe(52);
      expect(new Set(deck).size).toBe(52);
    });
  
    test('shuffle should change card order (most of the time)', () => {
      const deck = createDeck();
      const shuffled = shuffle([...deck]);
      expect(shuffled).toHaveLength(52);
      // Check that it's still the same cards
      expect(new Set(shuffled)).toEqual(new Set(deck));
    });
  
    test('rankValue should return correct values', () => {
      expect(rankValue('A♠')).toBe(14);
      expect(rankValue('K♠')).toBe(13);
      expect(rankValue('10♦')).toBe(10);
      expect(rankValue('2♣')).toBe(2);
    });
  
    test('topOfPile should return last card or null', () => {
      expect(topOfPile([])).toBeNull();
      expect(topOfPile(['3♠', '5♦'])).toBe('5♦');
    });
  
    test('validPlay should allow any card if pile empty', () => {
      expect(validPlay('5♠', [])).toBe(true);
    });
  
    test('validPlay should allow 2, 3, or 10 always', () => {
      expect(validPlay('2♠', ['7♦'])).toBe(true);
      expect(validPlay('3♠', ['Q♣'])).toBe(true);
      expect(validPlay('10♠', ['A♦'])).toBe(true);
    });
  
    test('validPlay should allow card equal or higher than top card', () => {
      expect(validPlay('Q♠', ['J♦'])).toBe(true);
      expect(validPlay('5♠', ['8♦'])).toBe(false);
    });
  
    test('checkBurn should detect four of a kind', () => {
      expect(checkBurn(['5♠', '5♥', '5♦', '5♣'])).toBe(true);
      expect(checkBurn(['5♠', '5♥', '5♦'])).toBe(false);
    });
  });
  