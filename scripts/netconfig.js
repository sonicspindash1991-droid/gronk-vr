// Online rooms: where the game connects, and the numbers you can tune.
// The address and key below are public (safe to keep in this file).
export const NET = {
  url: "wss://fznpdjcghbqghsrrnpyj.supabase.co/realtime/v1",
  key: "sb_publishable_Nx7QtsN6q1KFAmh1EAJ6tg_KDbDmt8m",
  MAX_PLAYERS: 8,     // players in one room, you included
  SEND_HZ: 10,        // how often your movement is sent while you move
  IDLE_HZ: 1,         // how often it is sent while you stand still
  PUBLIC_ROOMS: 5,    // PUBLIC1 ... PUBLIC5; a full one sends you to the next
  // Voice chat: these servers tell a player their own internet address, so two players can find each other.
  // No sound goes through them. Some strict networks also need a paid "TURN" relay; it would be added to this list.
  ICE_SERVERS: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }]
};
