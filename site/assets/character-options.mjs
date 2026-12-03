export const characterOptions = {
  gender: { neutral: 'Neutral', feminine: 'Feminine', masculine: 'Masculine' },
  hair: {
    short1: 'Short', long: 'Long', afro: 'Afro', bun: 'Bun', noHair1: 'Shaved', twists: 'Twists',
    longCurly: 'Long curls', bangs: 'Fringe', cornrows: 'Cornrows', bantuKnots: 'Bantu knots',
    dreads1: 'Locs', pomp: 'Pompadour', mediumStraight: 'Straight bob', mohawk: 'Mohawk', flatTop: 'Flat top'
  },
  eyes: {
    open: 'Open', happy: 'Happy', wink: 'Wink', closed: 'Closed', bright: 'Bright', relaxed: 'Relaxed',
    curious: 'Curious', focused: 'Focused'
  },
  expression: {
    smile: 'Smile', grin: 'Grin', calm: 'Calm', surprise: 'Surprised', smirk: 'Smirk',
    laugh: 'Laughing', thoughtful: 'Thoughtful', determined: 'Determined', pout: 'Pout'
  },
  eyewear: { none: 'No eyewear', sunglasses: 'Classic sunglasses', sunglasses2: 'Statement sunglasses', glasses2: 'Round glasses', glasses4: 'Bold frames' },
  shirt: { classic: 'Classic shirt', cobalt: 'Cobalt', charcoal: 'Charcoal', ivory: 'Porcelain', violet: 'Soft violet', teal: 'Lagoon teal' },
  tie: { none: 'No tie', cobalt: 'Cobalt tie', graphite: 'Graphite tie', bow: 'Velvet bow tie' },
  accessory: { none: 'No accessory', star: 'Star pin', prism: 'Prism pin', headphones: 'Studio headphones' }
};
export const premiumCharacterFields = ['eyewear', 'shirt', 'tie', 'accessory'];
export const defaultCharacter = {
  gender: 'neutral', hair: 'short1', eyes: 'open', expression: 'smile',
  eyewear: 'none', shirt: 'classic', tie: 'none', accessory: 'none'
};
