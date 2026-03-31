require('dotenv').config();
const fs = require('fs');
const { Telegraf, Markup, session } = require('telegraf');

const bot = new Telegraf(process.env.BOT_TOKEN);

bot.use(session());

function ensureOrdersFile() {
  if (!fs.existsSync('orders.json')) {
    fs.writeFileSync('orders.json', '[]');
  }
}

function getOrders() {
  ensureOrdersFile();
  const data = fs.readFileSync('orders.json', 'utf8');
  return JSON.parse(data || '[]');
}

function saveAllOrders(orders) {
  fs.writeFileSync('orders.json', JSON.stringify(orders, null, 2));
}

function generateOrderNumber() {
  const orders = getOrders();

  if (orders.length === 0) {
    return 'ORD-1001';
  }

  const nums = orders
    .map(order => Number(String(order.orderNo || '').replace('ORD-', '')))
    .filter(num => !isNaN(num));

  const maxNo = nums.length ? Math.max(...nums) : 1000;
  return `ORD-${maxNo + 1}`;
}

function saveOrder(orderData) {
  const orders = getOrders();
  orders.push(orderData);
  saveAllOrders(orders);
}

function updateOrderStatus(orderNo, newStatus) {
  const orders = getOrders();
  const order = orders.find(o => o.orderNo === orderNo);

  if (!order) {
    return false;
  }

  order.status = newStatus;
  saveAllOrders(orders);
  return true;
}

function findOrderByNumber(orderNo) {
  const orders = getOrders();
  return orders.find(o => o.orderNo === orderNo);
}

function showMainMenu(ctx, text = 'မင်္ဂလာပါ 🙏\nDiamond Recharge Bot မှ ကြိုဆိုပါတယ်') {
  return ctx.reply(
    text,
    Markup.keyboard([
      ['Buy Diamonds', 'Check Order'],
      ['Contact Admin']
    ]).resize()
  );
}

bot.start((ctx) => {
  ctx.session = {};
  showMainMenu(ctx);
});

bot.hears('Buy Diamonds', (ctx) => {
  ctx.session = {
    step: 'choose_game'
  };

  ctx.reply(
    'Game ရွေးပါ',
    Markup.keyboard([
      ['MLBB'],
      ['Back']
    ]).resize()
  );
});

bot.hears('MLBB', (ctx) => {
  if (!ctx.session) ctx.session = {};

  ctx.session.game = 'MLBB';
  ctx.session.step = 'choose_package';

  ctx.reply(
    'Package ရွေးပါ',
    Markup.keyboard([
      ['86 Diamonds 5400ks', '172 Diamonds'],
      ['Back']
    ]).resize()
  );
});

bot.hears(['86 Diamonds 5400ks', '172 Diamonds'], (ctx) => {
  if (!ctx.session) ctx.session = {};

  ctx.session.package = ctx.message.text;
  ctx.session.step = 'wait_uid';

  ctx.reply(
    'Game ID နဲ့ Server ID ကို ဒီပုံစံနဲ့ပို့ပါ\nဥပမာ: 12345678 2012'
  );
});

bot.hears('Check Order', (ctx) => {
  const orders = getOrders();
  const myOrders = orders.filter(order => order.user === ctx.from.username);

  if (myOrders.length === 0) {
    return ctx.reply('သင့်မှာ order မရှိသေးပါ');
  }

  let message = 'Your Orders\n\n';

  myOrders.forEach((order, index) => {
    message += `${index + 1}. ${order.orderNo} - ${order.game} - ${order.package}\n`;
    message += `Status: ${order.status || 'Pending'}\n`;
    message += `UID: ${order.uid}\n`;
    message += `Server: ${order.server}\n\n`;
  });

  ctx.reply(message);
});

bot.hears('Contact Admin', (ctx) => {
  ctx.reply('Admin Telegram: @Min_Han_Kox');
});

bot.hears('Back', (ctx) => {
  ctx.session = {};
  showMainMenu(ctx, 'Main Menu');
});

bot.command('orders', (ctx) => {
  const orders = getOrders();

  if (orders.length === 0) {
    return ctx.reply('orders.json ထဲမှာ order မရှိသေးပါ');
  }

  let message = 'All Orders\n\n';

  orders.forEach((order, index) => {
    message += `${index + 1}. ${order.orderNo} - ${order.status || 'Pending'}\n`;
  });

  ctx.reply(message);
});

bot.command('paid', (ctx) => {
  const parts = ctx.message.text.trim().split(/\s+/);

  if (parts.length !== 2) {
    return ctx.reply('အသုံးပြုပုံ: /paid ORD-1001');
  }

  const orderNo = parts[1];
  const updated = updateOrderStatus(orderNo, 'Paid');

  if (!updated) {
    const allOrders = getOrders().map(o => o.orderNo).join(', ');
    return ctx.reply(`Order No မတွေ့ပါ\nရှိတဲ့ order များ: ${allOrders || 'မရှိသေးပါ'}`);
  }

  ctx.reply(`${orderNo} ကို Paid အဖြစ်ပြောင်းပြီးပါပြီ`);
});

bot.command('done', async (ctx) => {
  const parts = ctx.message.text.trim().split(/\s+/);

  if (parts.length !== 2) {
    return ctx.reply('အသုံးပြုပုံ: /done ORD-1001');
  }

  const orderNo = parts[1];
  const updated = updateOrderStatus(orderNo, 'Done');

  if (!updated) {
    const allOrders = getOrders().map(o => o.orderNo).join(', ');
    return ctx.reply(`Order No မတွေ့ပါ\nရှိတဲ့ order များ: ${allOrders || 'မရှိသေးပါ'}`);
  }

  const order = findOrderByNumber(orderNo);

  if (order && order.chatId) {
    await ctx.telegram.sendMessage(
      order.chatId,
      `Your order ${orderNo} is DONE ✅`
    );
  }

  ctx.reply(`${orderNo} ကို Done အဖြစ်ပြောင်းပြီးပါပြီ`);
});

bot.on('photo', async (ctx) => {
  if (!ctx.session || ctx.session.step !== 'wait_screenshot') {
    return ctx.reply('အရင် order တင်ပြီး payment လုပ်ပါ');
  }

  const caption =
`Payment Screenshot Received ✅

Order No: ${ctx.session.orderNo || 'Unknown'}
User Name: ${ctx.from.first_name || 'No Name'}
Username: @${ctx.from.username || 'no_username'}
Game: ${ctx.session.game}
Package: ${ctx.session.package}`;

  const fileId = ctx.message.photo.slice(-1)[0].file_id;

  await ctx.telegram.sendPhoto(
    process.env.ADMIN_CHAT_ID,
    fileId,
    { caption }
  );

  await ctx.reply('Screenshot ကို admin ဆီပို့ပြီးပါပြီ။ စစ်ဆေးပေးနေပါတယ်။');

  ctx.session = {};
  showMainMenu(ctx, 'ဘာဆက်လုပ်ချင်ပါသလဲ?');
});

bot.on('text', async (ctx) => {
  if (!ctx.session || ctx.session.step !== 'wait_uid') {
    return;
  }

  const parts = ctx.message.text.trim().split(/\s+/);

  if (parts.length !== 2) {
    return ctx.reply('Format မှားပါတယ်\nဥပမာ: 12345678 2012');
  }

  const uid = parts[0];
  const server = parts[1];
  const orderNo = generateOrderNumber();

  saveOrder({
    orderNo,
    user: ctx.from.username,
    chatId: ctx.chat.id,
    game: ctx.session.game,
    package: ctx.session.package,
    uid,
    server,
    status: 'Pending'
  });

  const orderMessage =
`New Order 🔥

Order No: ${orderNo}
Status: Pending
User Name: ${ctx.from.first_name || 'No Name'}
Username: @${ctx.from.username || 'no_username'}
Game: ${ctx.session.game}
Package: ${ctx.session.package}
UID: ${uid}
Server: ${server}`;

  await ctx.telegram.sendMessage(process.env.ADMIN_CHAT_ID, orderMessage);

  ctx.session.orderNo = orderNo;
  ctx.session.step = 'wait_screenshot';

  await ctx.reply(
`Order Summary ✅

Order No: ${orderNo}
Status: Pending
Game: ${ctx.session.game}
Package: ${ctx.session.package}
UID: ${uid}
Server: ${server}

💰 Payment Info:
Wave: 09767670845 Ei Ni Tar
KBZ: 09450376634 Ni Ni Win

Payment ပြီးရင် screenshot ပို့ပါ`
  );
});

bot.launch();
console.log('Bot running...');
