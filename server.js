const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const { v4: uuid } = require('uuid');

const app = express();
const db = new sqlite3.Database('gacha.db');

// ① 建表（只建一次）
db.run(`CREATE TABLE IF NOT EXISTS images(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT,
  drawn INTEGER DEFAULT 0,
  secret TEXT
)`);

// ② 把 public 开放出去
app.use(express.static('public'));
app.use(express.json());

// ③ 游客：查剩余缩略图
app.get('/api/list', (req, res) => {
  db.all('SELECT id,filename FROM images WHERE drawn=0', (err, rows) => {
    if (err) return res.status(500).json({ msg: err.message });
    res.json(rows);
  });
});

// 游客抽卡  ↓  现在一次返回多张图
app.post('/api/draw', (req, res) => {
  const {key} = req.body;

  // 找出所有绑这把密钥且未抽的图
  db.all('SELECT * FROM images WHERE secret=? AND drawn=0', [key], (err, rows) => {
    if (rows.length === 0) return res.status(400).json({msg: '密钥无效或已被使用'});

    // 一次性把这几张标成“已抽”
    const ids = rows.map(r => r.id);
    const placeHolder = ids.map(() => '?').join(',');
    db.run(`UPDATE images SET drawn=1 WHERE id IN (${placeHolder})`, ids);

    // 返回文件名数组
    const files = rows.map(r => r.filename);
    res.json({files});
  });
});

// 老板生成密钥  ↓  现在能接收 {num:3}
app.post('/api/newKey', (req, res) => {
  const want = req.body.num || 1;               // 要绑几张图
  const newKey = uuid().slice(0, 8);            // 还是 8 位密钥

  // 先数数还有多少张未抽
  db.get('SELECT COUNT(*) as c FROM images WHERE drawn=0', (err, row) => {
    if (row.c < want) return res.json({msg: `图库只剩 ${row.c} 张，不够 ${want} 张`});

    // 随机挑 want 张，把同一把密钥写进去
    db.all('SELECT id FROM images WHERE drawn=0 ORDER BY RANDOM() LIMIT ?', want, (err, rows) => {
      const ids = rows.map(r => r.id);
      const placeHolder = ids.map(() => '?').join(',');
      db.run(`UPDATE images SET secret=? WHERE id IN (${placeHolder})`, [newKey, ...ids]);
      res.json({key: newKey, count: want});
    });
  });
});

// ⑥ 开门营业
app.listen(3000, () => console.log('服务员已就位！打开 http://localhost:3000 看看吧'));