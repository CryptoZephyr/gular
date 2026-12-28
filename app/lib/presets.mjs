// The choices on the launch form. The server only accepts these.
// reward: raw stock per 1,000,000 raw payment, so 200 is 2% at the test price of $100 a stock. window: seconds.
// off: 1/10000. level: raw stock a customer has to have put in to get the holder price
export const PRESETS={
  reward:{'1':100,'2':200,'3':300,'5':500},
  window:{none:0,'2m':120,'7d':604800,'30d':2592000},
  off:{none:0,'5':500,'10':1000},
  level:{'1':10_000,'5':50_000,'10':100_000},
};
export const LABELS={
  reward:{'1':'1%','2':'2%','3':'3%','5':'5%'},
  window:{none:'No returns','2m':'2 minutes','7d':'7 days','30d':'30 days'},
  off:{none:'No holder price','5':'5% off','10':'10% off'},
  level:{'1':'$1 of stock','5':'$5 of stock','10':'$10 of stock'},
};
