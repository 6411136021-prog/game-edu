/**
 * Edu-Mafia: Mock Network Players Simulator
 * Usage: node mock_players.js <ROOM_CODE>
 */

const http = require('http');

const roomCode = process.argv[2] ? process.argv[2].toUpperCase() : '';
if (!roomCode) {
    console.error("Please supply a Room Code: node mock_players.js ROOM-123");
    process.exit(1);
}

const API_BASE = 'http://127.0.0.1:8088/api.php';

const players = [
    { id: 'p_choojai', name: 'ชูใจ', avatar: '👩‍💻', clue: 'ใช้ร่างภาพวาดและลบออกได้มีสีดำ' },
    { id: 'p_piti', name: 'ปิติ', avatar: '🕵️', clue: 'เป็นแท่งยาวไส้ทำด้วยคาร์บอน' }
];

async function apiCall(action, params = {}) {
    let url = `${API_BASE}?action=${action}&roomCode=${roomCode}`;
    Object.keys(params).forEach(k => {
        url += `&${k}=${encodeURIComponent(params[k])}`;
    });

    return new Promise((resolve, reject) => {
        http.get(url, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (e) {
                    reject("Fail parse JSON: " + data);
                }
            });
        }).on('error', err => reject(err));
    });
}

async function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

async function run() {
    console.log(`📡 Simulating mock players for room: ${roomCode}`);
    
    // Join lobby
    for (const p of players) {
        console.log(`👤 Joining ${p.name}...`);
        await apiCall('join', {
            playerId: p.id,
            playerName: p.name,
            playerAvatar: p.avatar
        });
    }

    console.log("✅ Mock players joined. Waiting in lobby...");

    let statesSeen = {};

    while (true) {
        await sleep(1500);
        try {
            const data = await apiCall('poll');
            if (!data.success) {
                console.error("Poll error:", data.error);
                continue;
            }

            const room = data.room;
            const status = room.status;

            if (status === 'lobby') {
                console.log(`Lobby active. Connected players: ${room.players.map(p=>p.name).join(', ')}`);
            } 
            else if (status === 'revealing') {
                if (!statesSeen['revealing']) {
                    console.log("👀 Revealing roles! Submitting read reveals...");
                    for (const p of players) {
                        await apiCall('submit_reveal', { playerId: p.id });
                    }
                    statesSeen['revealing'] = true;
                }
            } 
            else if (status === 'learning') {
                if (!statesSeen[`learning_${room.currentQuestionIndex}`]) {
                    console.log(`✏️ Learning Round ${room.roundNumber}! Submitting clues...`);
                    for (const p of players) {
                        const val = room.gameMode === 'spy' ? p.clue : 'A';
                        await apiCall('submit_action', { playerId: p.id, value: val });
                    }
                    statesSeen[`learning_${room.currentQuestionIndex}`] = true;
                }
            } 
            else if (status === 'debate') {
                // Wait
            } 
            else if (status === 'voting') {
                if (!statesSeen[`voting_${room.currentQuestionIndex}`]) {
                    console.log("🗳️ Voting phase! Mock players voting...");
                    for (const p of players) {
                        await apiCall('submit_vote', { playerId: p.id, targetId: 'skip' });
                    }
                    statesSeen[`voting_${room.currentQuestionIndex}`] = true;
                }
            } 
            else if (status === 'gameover') {
                console.log("🏆 Game Over! Reason:", room.reason);
                console.log("Cleaning up mock players run...");
                process.exit(0);
            }
        } catch (err) {
            console.error("Cycle error:", err);
        }
    }
}

run();
