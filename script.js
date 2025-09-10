// ------------------ Firebase Setup ------------------
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "september-76e0a.firebaseapp.com",
  databaseURL: "https://september-76e0a-default-rtdb.firebaseio.com",
  projectId: "september-76e0a",
  storageBucket: "september-76e0a.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// ------------------ Backend Setup ------------------
const backend = "https://assffbe.vercel.app"; // ← your Vercel URL

// ------------------ Page Navigation ------------------
function showPage(n){
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById('page'+n).classList.add('active');
}

function generateId(){
  const n=document.getElementById('playerName').value.trim();
  let i=n.split(' ').map(x=>x[0]).join('').toUpperCase()||'X';
  document.getElementById('generatedId').value=i+Math.floor(Math.random()*9000+1000);
}

document.getElementById('startBtn').addEventListener('click', ()=> showPage(1));
document.getElementById('backToReg').addEventListener('click', ()=> showPage(1));
document.getElementById('summaryBack').addEventListener('click', ()=> showPage(2));
document.getElementById('playerName').addEventListener('input', generateId);

// ------------------ Player & Board ------------------
let bingoBoardElems = [], playerRef=null, playerObj=null;

document.getElementById('registerBtn').addEventListener('click', async ()=>{
  const name = document.getElementById('playerName').value.trim();
  const phone = document.getElementById('playerPhone').value.trim();
  const payment = document.getElementById('playerPayment').value;
  const boardChoice = document.getElementById('boardSelect').value || null;
  if(!name || !phone || !payment){ alert('Please fill all fields'); return; }
  generateId();

  try {
    const res = await fetch(`${backend}/api/register`, {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ name, phone, payment, desiredBoard: boardChoice })
    });
    const data = await res.json();
    if(!res.ok) throw new Error(data?.message || 'Registration failed');
    playerObj = data.player;
    playerRef = playerObj.id;
    await loadBoard(playerObj.boardId);
    document.getElementById('summaryName').value = name;
    showPage(2);
  } catch(err){
    console.error(err);
    alert('Registration error: ' + (err.message||err));
  }
});

// ------------------ Load Board ------------------
async function loadBoard(boardId){
  if(!boardId) { alert('No board assigned yet'); return; }
  try {
    const res = await fetch(`${backend}/api/board?boardId=${boardId}`);
    const data = await res.json();
    if(!res.ok) throw new Error(data?.message || 'Board fetch failed');
    renderBoard(data.board);
  } catch(e){
    console.error(e); alert('Could not load board: ' + e.message);
  }
}

function renderBoard(board){
  const container = document.getElementById('bingoBoard');
  container.innerHTML = ''; bingoBoardElems = [];
  board.forEach((val, idx)=>{
    const d = document.createElement('div');
    d.textContent = (idx === 12) ? '❤️' : val;
    if(idx === 12) d.classList.add('free','active');
    d.addEventListener('click', ()=> {
      d.classList.toggle('active');
      checkWinFrontend();
    });
    container.appendChild(d);
    bingoBoardElems.push(d);
  });
}

// ------------------ Check Win ------------------
function checkWinFrontend(){
  const s = 5;
  const g = [];
  for(let r=0;r<s;r++) g[r] = bingoBoardElems.slice(r*s, r*s+s);
  for(let r=0;r<s;r++) if(g[r].every(c=>c.classList.contains('active'))) return announceWin();
  for(let c=0;c<s;c++) if(g.every(row=>row[c].classList.contains('active'))) return announceWin();
  if([0,1,2,3,4].every(i=>g[i][i].classList.contains('active'))) return announceWin();
  if([0,1,2,3,4].every(i=>g[i][s-1-i].classList.contains('active'))) return announceWin();
}

let alreadyAnnounced = false;
function announceWin(){
  if(alreadyAnnounced) return;
  alreadyAnnounced = true;
  alert('🎉 You have Bingo! Sending validation to server...');
  fetch(`${backend}/api/game`, {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ action: 'validate', playerId: playerRef })
  }).then(r=>r.json()).then(j=>{
    if(j.valid) {
      alert('✅ Bingo validated by server! Prize recorded.');
      document.getElementById('withdrawBtn').disabled = false;
      document.getElementById('withdrawAmount').value = j.prize || 0;
      document.getElementById('currentETB').value = j.prize || 0;
    } else {
      alert('⚠️ Server says not valid yet: ' + (j.reason || 'unknown'));
    }
  }).catch(e=>{ console.error(e); alert('Validation request failed'); });
}

// ------------------ Firebase Real-time Numbers ------------------
const numbersRef = db.ref('numbers');
numbersRef.on('value', snapshot => {
  const nums = snapshot.val() || [];
  const last = nums[nums.length - 1] || 'Waiting...';
  document.getElementById('calledNumber').textContent = last;

  const history = document.getElementById('numbersHistory');
  if(history){
    history.innerHTML = '';
    nums.slice().reverse().slice(0, 40).forEach(n => {
      const k = document.createElement('div'); k.classList.add('num'); k.textContent = n;
      history.appendChild(k);
    });
  }
});

// ------------------ Firebase Real-time Winners ------------------
const winnersRef = db.ref('winners');
winnersRef.on('child_added', snapshot => {
  const winner = snapshot.val();
  if(winner.name && winner.boardId) alert(`🎉 Bingo Winner: ${winner.name}, Board ID: ${winner.boardId} 🎉`);
});

// ------------------ Withdraw Button ------------------
document.getElementById('withdrawBtn').addEventListener('click', async ()=>{
  const amount = +document.getElementById('withdrawAmount').value || 0;
  if(amount <= 0) { alert('Invalid withdraw amount'); return; }
  try {
    const res = await fetch(`${backend}/api/withdraw`, {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ playerId: playerRef, amount })
    });
    const j = await res.json();
    if(res.ok) {
      alert('Withdraw request submitted');
      document.getElementById('withdrawBtn').disabled = true;
    } else {
      alert('Withdraw failed: ' + (j.message || 'error'));
    }
  } catch(e){ console.error(e); alert('Withdraw error'); }
});

// ------------------ Utilities ------------------
(function populateBoards(){
  const sel = document.getElementById('boardSelect');
  for(let i=1;i<=1000;i++){
    const o = document.createElement('option'); o.value = i; o.textContent = `Board ${i}`; sel.appendChild(o);
  }
})();
