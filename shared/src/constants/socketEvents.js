export const SOCKET_EVENTS = {
  // Lobby & Sync (Client -> Server)
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  ROOM_KICK: 'room:kick',
  ROOM_SELECT_TOKEN: 'room:select_token',
  ROOM_UPDATE_SETTINGS: 'room:update_settings',
  ROOM_READY: 'room:ready',
  ROOM_START: 'room:start',
  ROOM_RECONNECT: 'room:reconnect',

  // Lobby & Sync (Server -> Client)
  ROOM_STATE_UPDATED: 'room:state_updated',
  ROOM_KICKED: 'room:kicked',
  GAME_STARTED: 'game:started',
  GAME_STATE_SYNC: 'game:state_sync',

  // Matchmaking
  MATCHMAKING_JOIN: 'matchmaking:join',
  MATCHMAKING_CANCEL: 'matchmaking:cancel',
  MATCHMAKING_STATUS: 'matchmaking:status',
  MATCHMAKING_FOUND: 'matchmaking:found',

  // Pause & Resume
  GAME_PAUSE: 'game:pause',
  GAME_RESUME: 'game:resume',
  GAME_PAUSED: 'game:paused',
  GAME_RESUMED: 'game:resumed',
  GAME_PAUSE_REQUEST: 'game:pause_request',
  GAME_PAUSE_REQUESTED: 'game:pause_requested',
  GAME_PAUSE_DISMISS_REQUEST: 'game:pause_dismiss_request',
  GAME_PAUSE_READY: 'game:pause_ready',
  GAME_SURRENDER: 'game:surrender',

  // Turns & Dice
  TURN_ROLL_DICE: 'turn:roll_dice',
  TURN_END: 'turn:end',
  TURN_EXTEND_TIME: 'turn:extend_time',
  TURN_TIME_EXTENDED: 'turn:time_extended',
  TURN_DICE_ROLLED: 'turn:dice_rolled',
  PLAYER_MOVED: 'player:moved',
  TURN_CHANGED: 'turn:changed',
  CARD_DRAWN: 'card:drawn',
  PLAYER_ACTIVITY_STATUS: 'player:activity_status',

  // Tactical Misc Cards
  MISC_USE_CARD: 'misc:use_card',
  MISC_DECLINE_REACTION: 'misc:decline_reaction',
  MISC_CARD_OBTAINED: 'misc:card_obtained',
  MISC_CARD_USED: 'misc:card_used',

  // Properties & Rent
  PROPERTY_BUY: 'property:buy',
  PROPERTY_DECLINE: 'property:decline',
  RENT_CLAIM: 'rent:claim',
  PROPERTY_BOUGHT: 'property:bought',
  RENT_PAID: 'rent:paid',
  RENT_PENDING: 'rent:pending',

  // Auctions
  AUCTION_BID: 'auction:bid',
  AUCTION_PASS: 'auction:pass',
  AUCTION_STARTED: 'auction:started',
  AUCTION_UPDATED: 'auction:updated',
  AUCTION_ENDED: 'auction:ended',

  // Buildings & Mortgages
  BUILDING_BUY: 'building:buy',
  BUILDING_SELL: 'building:sell',
  BUILDING_AUCTION_BID: 'building:auction_bid',
  BUILDING_AUCTION_PASS: 'building:auction_pass',
  PROPERTY_MORTGAGE: 'property:mortgage',
  PROPERTY_UNMORTGAGE: 'property:unmortgage',
  MORTGAGE_TRANSFER_DECISION: 'mortgage:transfer_decision',
  BUILDING_UPDATED: 'building:updated',
  PROPERTY_MORTGAGED: 'property:mortgaged',
  BUILDING_AUCTION_STARTED: 'building:auction_started',

  // Jail
  JAIL_PAY_FINE: 'jail:pay_fine',
  JAIL_USE_CARD: 'jail:use_card',
  JAIL_ROLL_DOUBLE: 'jail:roll_double',
  PLAYER_JAILED: 'player:jailed',
  PLAYER_RELEASED_FROM_JAIL: 'player:released_from_jail',

  // Trade, Debt Settlement & Chat
  TRADE_OFFER: 'trade:offer',
  TRADE_RESPOND: 'trade:respond',
  DEBT_SETTLE_OFFER: 'debt:settle_offer',
  DEBT_SETTLE_RESPOND: 'debt:settle_respond',
  DEBT_LIQUIDATE_ASSETS: 'debt:liquidate_assets',
  CHAT_SEND: 'chat:send',
  TRADE_RECEIVED: 'trade:received',
  TRADE_RESOLVED: 'trade:resolved',
  CHAT_MESSAGE: 'chat:message',

  // Endgame & Errors
  PLAYER_DECLARE_BANKRUPTCY: 'player:declare_bankruptcy',
  PLAYER_BANKRUPT: 'player:bankrupt',
  GAME_OVER: 'game:over',
  ERROR: 'error:message',

  // Secret Admin Controls
  GOD_SET_PLAN: 'god:set_plan',
  GOD_CLEAR_PLAN: 'god:clear_plan',
};
