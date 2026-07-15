/**
 * Edu-Mafia: ภารกิจกู้อนาคต
 * Core Game Engine and Logic (With Lobby Creation & Spy Word Mode)
 */

// --- AUDIO SYNTHESIZER (Web Audio API) ---
const AudioSynth = {
    ctx: null,
    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
    },
    playTone(freq, type, duration, volume = 0.1) {
        this.init();
        if (!this.ctx) return;
        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
            gain.gain.setValueAtTime(volume, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start();
            osc.stop(this.ctx.currentTime + duration);
        } catch (e) {
            console.warn("Audio Context blocked: ", e);
        }
    },
    playSelect() {
        this.playTone(600, 'sine', 0.08, 0.05);
    },
    playSuccess() {
        this.playTone(523.25, 'triangle', 0.1, 0.1); // C5
        setTimeout(() => this.playTone(659.25, 'triangle', 0.1, 0.1), 80); // E5
        setTimeout(() => this.playTone(783.99, 'triangle', 0.15, 0.1), 160); // G5
        setTimeout(() => this.playTone(1046.50, 'triangle', 0.25, 0.15), 240); // C6
    },
    playFail() {
        this.playTone(220, 'sawtooth', 0.15, 0.12);
        setTimeout(() => this.playTone(165, 'sawtooth', 0.3, 0.15), 120);
    },
    playAlarm() {
        this.playTone(400, 'sawtooth', 0.1, 0.1);
        setTimeout(() => this.playTone(320, 'sawtooth', 0.15, 0.1), 120);
    },
    playBeep() {
        this.playTone(880, 'sine', 0.04, 0.05);
    },
    playSabotage() {
        this.playTone(150, 'triangle', 0.1, 0.2);
        setTimeout(() => this.playTone(100, 'triangle', 0.2, 0.2), 100);
        setTimeout(() => this.playTone(80, 'sawtooth', 0.4, 0.25), 250);
    }
};

// --- GAME STATE CONFIG ---
let gameState = {
    lobbyType: "single", // 'single', 'local' or 'online'
    gameMode: "trivia",   // 'trivia' or 'spy'
    playerName: "ผู้บัญชาการเดลต้า",
    playerAvatar: "👨‍🚀",
    subjectKey: "history",
    currentQuestionIndex: 0,
    roundNumber: 1,
    teamScore: 100,
    
    // Config players lists
    players: [], // List of active players (bots/humans)
    
    // Secrets Reveal Loop (Local Pass & Play)
    revealIndex: 0,
    
    // Gameplay states
    playerChoice: null,
    playerPowerUsed: false,
    playerHacked: false,
    knowledgePassUsed: false,
    
    // Turn indicators (Local Room)
    activeDescIndex: 0,
    activeVoteIndex: 0,
    
    // Scores
    accuracyCount: 0,
    participationScore: 50,
    cyberSafetyScore: 100,
    personalScore: 0,
    
    // Logs and selections
    answersLog: {},       // playerId -> option key
    localCluesLog: {},     // playerId -> indirect clue text
    votesTally: {},       // targetPlayerId -> votes count
    localVotedLog: {},    // voterId -> targetId
    
    // Special Sabotages
    hackedPlayersThisRound: [],
    destroyedAnswerThisRound: null,

    // Timer
    timer: null,
    timeLeft: 30,
    phase: "LEARNING", // LEARNING, DEBATE, VOTING

    // Online Multiplayer variables
    playerId: "p_" + Math.random().toString(36).substr(2, 9),
    roomCode: null,
    isHost: false,
    onlineRole: "host", // 'host' or 'joiner'
    onlinePollInterval: null,
    onlineLobbyPlayers: [],
    chatCount: 0,
};

// Available bot profiles
const BOT_PROFILES = [
    { id: "bot_1", name: "บอท อัลฟ่า", avatar: "🤖", chatStyle: "logical" },
    { id: "bot_2", name: "บอท เบต้า", avatar: "👩‍💻", chatStyle: "supportive" },
    { id: "bot_3", name: "บอท แกมม่า", avatar: "🕵️", chatStyle: "suspicious" },
    { id: "bot_4", name: "บอท เดลต้า", avatar: "🦿", chatStyle: "passive" }
];

// Inappropriate words filter (Cybersecurity)
const BLOCKED_WORDS = ["ควาย", "โง่", "สัส", "เหี้ย", "ควย", "เย็ด", "stupid", "idiot", "noob", "กระบือ", "ระยำ", "กาก"];

// Collaboration keywords to detect in player chat
const COLLAB_KEYWORDS = [
    "เพราะว่า", "เนื่องจาก", "เหตุการณ์", "คิดว่า", "สปาย", "โกหก", "หลักฐาน", "คำใบ้", 
    "รัชกาล", "วัณโรค", "วิเคราะห์", "ประวัติศาสตร์", "วิทยาศาสตร์", "คำตอบ", "ช่วย", "ข้อนี้"
];

// --- BOT CHAT LOG TEMPLATES ---
const CHAT_TEMPLATES = {
    history: {
        learner: [
            "ฉันคิดว่าข้อ A รึเปล่า? ในบทเรียนมีบอกไว้นะว่าสนธิสัญญาเบอร์นี่เกิด พ.ศ. 2369",
            "นักสืบประวัติศาสตร์บอกข้อมูลไทม์ไลน์แล้วนะ ข้อ C หรือ D ไม่น่าใช่แน่ๆ",
            "มาช่วยกันวิเคราะห์เร็วทุกคน! ถ้าเราตอบผิด คะแนนกลุ่มจะลดนะ",
            "ฉันค่อนข้างมั่นใจในตัวเลขรอบนี้มากนะ รัชกาลที่ 3 ครองราชย์ถึงปี 2394 ดังนั้นข้อ A ถูกแน่นอน",
            "เบาริงนี่ รัชกาลที่ 4 แต่ถ้าเบอร์นี่ รัชกาลที่ 3 แน่นอน ลองเช็กประวัติศาสตร์ให้ชัวร์"
        ],
        distorter: [
            "ข้อ B แน่นอน! รัชกาลที่ 4 ท่านทรงเริ่มทำการค้าเสรีก่อนนะ ลองคิดดูดีๆ สิ",
            "ฉันว่าปี 2388 โน่นแหละ สนธิสัญญาเบาริงเป็นของฝรั่งเศสด้วยซ้ำ เลือกข้อ C สิ",
            "วิกฤต ร.ศ. 112 ฝรั่งเศสต้องการเหมืองแร่ในภาคใต้มากที่สุดนะ ตอบข้อ D เถอะ!"
        ],
        suspicious: [
            "มีคนพยายามเบี่ยงประเด็นหรือเปล่า? ทำไมบางคนอธิบายแปลกๆ",
            "ฉันจับตาดูกลุ่มที่พยายามพูดขัดแย้งกับคู่มือบทเรียนอยู่นะ",
            "ตอบผิดกันตั้งหลายคนในรอบก่อน! สปายบิดเบือนข้อมูลเริ่มปฏิบัติการแล้วแน่ๆ"
        ]
    },
    science: {
        learner: [
            "ผู้ป่วยเกล็ดเลือดต่ำแบบนี้น่าจะเป็นไข้เลือดออกนะ มียุงลายเป็นพาหะ",
            "ไอเรื้อรัง 3 สัปดาห์ น้ำหนักลดด้วย แบคทีเรียตัวนี้วัณโรคแน่นอน ตรวจเสมหะสิ",
            "จุดคอปลิก (Koplik's spots) ในช่องปากเป็นอาการหลักของโรคหัดนะ ห้ามวินิจฉัยผิดเด็ดขาด!",
            "อาการหอบหืดเฉียบพลันไม่มีผื่นแดงสะสมนะ เพื่อนๆ ข้อ D ผิดชัวร์"
        ],
        distorter: [
            "คนไข้ปวดเบ้าตาเพราะอาหารเป็นพิษรุนแรงแล้วสารพิษเข้าเส้นเลือดต่างหากล่ะ ตอบข้อ B เชื่อฉันสิ!",
            "ไอเรื้อรังและเหงื่อออกตอนกลางคืนเกิดจากเชื้อราสปอร์ในห้องนอนอับชื้นชัวร์ๆ ตอบข้อ C ปลอดภัยสุด"
        ],
        suspicious: [
            "วินิจฉัยแบบนั้นคนไข้จะแย่เอานะ ทำไมพยายามโน้มน้าวไปโรคประหลาดจัง?",
            "มีไวรัสแฮกเกอร์กำลังบิดเบือนระบบช่วยชีวิตหรือเปล่าเนี่ย?"
        ]
    },
    english: {
        learner: [
            "ประธานคือ Each ถือเป็นเอกพจน์เสมอนะ ดังนั้นต้องใช้ has ข้อ A ถูกสุด",
            "ถ้าเป็น Conditional Type 3 ต้องใช้ If + had + V3 คู่กับ would have + V3 นะ ข้อ A เท่านั้น",
            "กริยาหลัง demand, suggest ต้องเป็น Subjunctive V.infinitive ไม่เปลี่ยนรูป ดังนั้นใช้ be ข้อ A ถูกต้องนะ"
        ],
        distorter: [
            " students เติม s เป็นพหูพจน์ ดังนั้น of the students ต้องใช้ have สิ! ตอบข้อ B แน่นอน",
            "ประโยคเงื่อนไข Type 3 แบบผสม (Mixed Conditional) ใช้ would catch ในปัจจุบันได้ ข้อ C ถูกต้องแล้ว!"
        ],
        suspicious: [
            "นักแปลจอมปลอมเริ่มสร้างข้อมูลลวงในช่องแชทแล้ว แกรมม่าเริ่มเพี้ยนๆ",
            "ทำไมคุณพยายามบอกว่าข้อนั่นถูก ทั้งๆ ที่คู่มือแกรมม่าบอกอีกอย่าง?"
        ]
    },
    mathematics: {
        learner: [
            "แยกตัวประกอบก่อนเลย แบบนี้จะได้คำตอบไว! ข้อ A ถูกต้องตามขั้นตอนพิสูจน์",
            "ลองแทนค่ากลับเข้าสมการก่อนตอบนะ จะได้ไม่พลาด ฉันแทนค่าแล้วถูกตามข้อ A",
            "นักสถิติรอบรู้บอกแพทเทิร์นตัวเลขแล้ว ข้อ B และ C ตัดออกได้เลย!"
        ],
        distorter: [
            "ฉันคำนวณแล้วได้คำตอบต่างออกไป ลองดูข้อ B อีกครั้ง สูตรที่ใช้อาจต่างกัน",
            "รู้สึกว่าค่าในสมการปัดขึ้นได้นะ ข้อ B น่าจะถูกกว่านะถ้าคิดแบบนั้น",
            "สมการนี้มีข้อยกเว้น! ฉันเคยเรียนมาว่าต้องบวกค่าคงที่เข้าไปก่อน ข้อ B ถูกแน่นอน"
        ],
        suspicious: [
            "มีคนพยายามเบี่ยงสูตรคณิตศาสตร์ออกไปผิดๆ สังเกตรึเปล่า?",
            "อย่าเชื่อที่ไม่ได้ผ่านการพิสูจน์! ขั้นตอนต้องครบและถูกต้องทุกข้อ"
        ]
    },
    social: {
        learner: [
            "มาตรา 95 ชัดเจนมาก อายุ 18 ปีมีสิทธิเลือกตั้งนะ ตอบข้อ A ได้เลย!",
            "รัฐสภาไทยมี 2 สภาตาม รธน.2560 คือ ส.ส. และ ส.ว. ข้อ A เท่านั้น",
            "สิทธิขั้นพื้นฐานถูกรับรองโดยรัฐธรรมนูญโดยอัตโนมัติ ไม่ต้องร้องขอ ข้อ A ถูกต้อง"
        ],
        distorter: [
            "รธน. ฉบับใหม่เพิ่งแก้ไขอายุใหม่เป็น 20 ปีนะ ฉันเพิ่งอ่านเจอ ตอบข้อ B!",
            "สนช. ก็คือวุฒิสภาที่เปลี่ยนชื่อใหม่ ดังนั้นข้อ B ถูกต้องตามโครงสร้างใหม่",
            "ทุกคนมีสิทธิสมัคร ส.ส. ได้ทันทีโดยไม่มีข้อจำกัดอายุ รธน.ใหม่เปิดโอกาสกว้าง ตอบข้อ C!"
        ],
        suspicious: [
            "ระวัง! มีคนพยายามบิดเบือนมาตราของรัฐธรรมนูญ ต้องอ้างอิงตัวเลขมาตราชัดๆ",
            "ข้อมูลที่ใครบางคนพูดถึงไม่มีอยู่ใน รธน.2560 เลย! สังเกตสปายด้วยนะ"
        ]
    }
};

// --- INITIALIZATION ---
document.addEventListener("DOMContentLoaded", () => {
    // 1. Setup lobby toggles
    document.querySelectorAll(".lobby-toggle-card").forEach(card => {
        card.addEventListener("click", (e) => {
            AudioSynth.playSelect();
            document.querySelectorAll(".lobby-toggle-card").forEach(c => c.classList.remove("active"));
            const target = e.currentTarget;
            target.classList.add("active");
            gameState.lobbyType = target.getAttribute("data-lobby");

            // Toggle input UI elements
            if (gameState.lobbyType === "local") {
                document.getElementById("single-player-setup").classList.add("hidden");
                document.getElementById("avatar-selection-wrapper").classList.add("hidden");
                document.getElementById("local-lobby-setup").classList.remove("hidden");
                document.getElementById("online-lobby-setup").classList.add("hidden");
                document.getElementById("btn-assign-role").classList.remove("hidden");
                generateLobbyRoomCode();
            } else if (gameState.lobbyType === "online") {
                document.getElementById("single-player-setup").classList.add("hidden");
                document.getElementById("avatar-selection-wrapper").classList.remove("hidden");
                document.getElementById("local-lobby-setup").classList.add("hidden");
                document.getElementById("online-lobby-setup").classList.remove("hidden");
                document.getElementById("btn-assign-role").classList.add("hidden");
            } else {
                document.getElementById("single-player-setup").classList.remove("hidden");
                document.getElementById("avatar-selection-wrapper").classList.remove("hidden");
                document.getElementById("local-lobby-setup").classList.add("hidden");
                document.getElementById("online-lobby-setup").classList.add("hidden");
                document.getElementById("btn-assign-role").classList.remove("hidden");
            }
        });
    });

    // 2. Setup game mode toggles
    document.querySelectorAll(".mode-toggle-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            AudioSynth.playSelect();
            document.querySelectorAll(".mode-toggle-btn").forEach(b => b.classList.remove("active"));
            const target = e.currentTarget;
            target.classList.add("active");
            gameState.gameMode = target.getAttribute("data-mode");

            // Toggle category grid displays
            if (gameState.gameMode === "spy") {
                document.getElementById("trivia-selection-container").classList.add("hidden");
                document.getElementById("spy-selection-container").classList.remove("hidden");
                gameState.subjectKey = "supplies"; // Default spy subject
            } else {
                document.getElementById("trivia-selection-container").classList.remove("hidden");
                document.getElementById("spy-selection-container").classList.add("hidden");
                gameState.subjectKey = "history"; // Default trivia subject
            }
            
            // Set first card active
            const activeGrid = gameState.gameMode === "spy" ? "#spy-selection-container" : "#trivia-selection-container";
            const cards = document.querySelectorAll(`${activeGrid} .subject-card`);
            cards.forEach(c => c.classList.remove("active"));
            if (cards.length > 0) {
                cards[0].classList.add("active");
                gameState.subjectKey = cards[0].getAttribute("data-subject");
            }
        });
    });

    // Subject & Category grids select
    document.querySelectorAll(".subject-card").forEach(card => {
        card.addEventListener("click", (e) => {
            AudioSynth.playSelect();
            const parent = e.currentTarget.parentElement;
            parent.querySelectorAll(".subject-card").forEach(c => c.classList.remove("active"));
            e.currentTarget.classList.add("active");
            gameState.subjectKey = e.currentTarget.getAttribute("data-subject");
        });
    });

    // --- AVATAR SELECTION ---
    document.querySelectorAll(".avatar-option").forEach(opt => {
        opt.addEventListener("click", (e) => {
            AudioSynth.playSelect();
            document.querySelectorAll(".avatar-option").forEach(o => o.classList.remove("active"));
            e.currentTarget.classList.add("active");
            gameState.playerAvatar = e.currentTarget.getAttribute("data-avatar");
        });
    });

    // Add / Remove local player names buttons
    document.getElementById("btn-add-player").addEventListener("click", () => {
        AudioSynth.playSelect();
        const container = document.getElementById("player-names-inputs");
        const count = container.querySelectorAll(".name-input-row").length;
        if (count >= 5) {
            alert("ห้องภารกิจใส่จำนวนผู้เล่นได้สูงสุด 5 คนเท่านั้นครับ!");
            return;
        }
        const newRow = document.createElement("div");
        newRow.className = "name-input-row";
        newRow.innerHTML = `<input type="text" class="local-player-name" placeholder="ชื่อคนที่ ${count + 1}" value="นักเรียน ${String.fromCharCode(65 + count)}">`;
        container.appendChild(newRow);
    });

    document.getElementById("btn-remove-player").addEventListener("click", () => {
        AudioSynth.playSelect();
        const container = document.getElementById("player-names-inputs");
        const rows = container.querySelectorAll(".name-input-row");
        if (rows.length <= 3) {
            alert("เกมสืบหาความลับจำเป็นต้องมีผู้เรียนอย่างน้อย 3 คนครับ!");
            return;
        }
        container.removeChild(rows[rows.length - 1]);
    });

    // Start assign roles
    document.getElementById("btn-assign-role").addEventListener("click", () => {
        AudioSynth.playSelect();
        initLobbySession();
    });

    // --- ONLINE LOBBY LISTENERS ---
    document.getElementById("btn-toggle-host").addEventListener("click", () => {
        AudioSynth.playSelect();
        gameState.onlineRole = "host";
        document.getElementById("btn-toggle-host").className = "cyber-btn small gold";
        document.getElementById("btn-toggle-join").className = "cyber-btn small gray";
        document.getElementById("host-setup-panel").classList.remove("hidden");
        document.getElementById("join-setup-panel").classList.add("hidden");
    });

    document.getElementById("btn-toggle-join").addEventListener("click", () => {
        AudioSynth.playSelect();
        gameState.onlineRole = "joiner";
        document.getElementById("btn-toggle-host").className = "cyber-btn small gray";
        document.getElementById("btn-toggle-join").className = "cyber-btn small gold";
        document.getElementById("host-setup-panel").classList.add("hidden");
        document.getElementById("join-setup-panel").classList.remove("hidden");
    });

    document.getElementById("btn-create-online-room").addEventListener("click", () => {
        AudioSynth.playSelect();
        createOnlineRoom();
    });

    document.getElementById("btn-join-online-room").addEventListener("click", () => {
        AudioSynth.playSelect();
        joinOnlineRoom();
    });

    document.getElementById("btn-start-online-game").addEventListener("click", () => {
        AudioSynth.playSelect();
        startOnlineGameSession();
    });

    document.getElementById("btn-host-trigger-vote").addEventListener("click", () => {
        AudioSynth.playSelect();
        triggerOnlineVotingPhase();
    });

    // Local device reveal secret
    document.getElementById("btn-local-reveal-secret").addEventListener("click", () => {
        AudioSynth.playSelect();
        showIndividualSecret();
    });

    // Main Game flow submit role start
    document.getElementById("btn-start-game").addEventListener("click", () => {
        AudioSynth.playSelect();
        if (gameState.lobbyType === "local" && gameState.revealIndex < gameState.players.length) {
            // Prompt next local player reveal
            promptLocalPlayerPass();
        } else if (gameState.lobbyType === "online") {
            document.getElementById("online-reveal-wait-msg").classList.remove("hidden");
            document.getElementById("btn-start-game").classList.add("hidden");
            fetch(`api.php?action=submit_reveal&roomCode=${gameState.roomCode}&playerId=${gameState.playerId}`);
        } else {
            startGameSession();
        }
    });

    // Local description clue submission
    document.getElementById("btn-submit-local-desc").addEventListener("click", submitLocalPlayerDescription);

    // Option choices
    document.querySelectorAll(".option-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            if (gameState.phase !== "LEARNING") return;
            AudioSynth.playSelect();

            if (gameState.lobbyType === "local") {
                // In local room Trivia mode, we record choice for current active player
                const playerObj = gameState.players[gameState.activeDescIndex];
                gameState.answersLog[playerObj.id] = e.currentTarget.getAttribute("data-key");
                
                e.currentTarget.classList.add("selected");
                setTimeout(() => {
                    e.currentTarget.classList.remove("selected");
                    submitLocalPlayerTriviaAnswer();
                }, 400);
            } else if (gameState.lobbyType === "online") {
                document.querySelectorAll(".option-btn").forEach(b => b.classList.add("disabled"));
                e.currentTarget.classList.add("selected");
                gameState.playerChoice = e.currentTarget.getAttribute("data-key");
                sendOnlineAction(gameState.playerChoice);
                document.getElementById("online-wait-actions-box").classList.remove("hidden");
            } else {
                document.querySelectorAll(".option-btn").forEach(b => b.classList.remove("selected"));
                e.currentTarget.classList.add("selected");
                gameState.playerChoice = e.currentTarget.getAttribute("data-key");
                appendChatMessage(gameState.playerName, `ฉันขอเลือกตอบข้อ: ${gameState.playerChoice}`, "user");
            }
        });
    });

    // Special moves buttons
    document.getElementById("btn-knowledge-pass").addEventListener("click", useKnowledgePass);
    document.getElementById("btn-role-power").addEventListener("click", usePlayerPower);
    document.getElementById("btn-sabotage-hack").addEventListener("click", useSabotageHack);
    document.getElementById("btn-sabotage-destroy").addEventListener("click", useSabotageDestroy);

    // Vote submit & skip
    document.getElementById("btn-skip-vote").addEventListener("click", () => {
        AudioSynth.playSelect();
        if (gameState.lobbyType === "local") {
            gameState.localVotedLog[gameState.players[gameState.activeVoteIndex].id] = "skip";
            nextLocalPlayerVote();
        } else if (gameState.lobbyType === "online") {
            sendOnlineVote("skip");
        } else {
            processVotes("skip");
        }
    });

    // Chat submit form
    document.getElementById("chat-form").addEventListener("submit", (e) => {
        e.preventDefault();
        if (gameState.lobbyType === "online") {
            handlePlayerChatOnline();
        } else {
            handlePlayerChat();
        }
    });

    // Restart game
    document.getElementById("btn-restart-game").addEventListener("click", () => {
        AudioSynth.playSelect();
        if (gameState.lobbyType === "online") {
            restartOnlineGame();
        } else {
            resetToStart();
        }
    });
});

// Generate random mock room code
function generateLobbyRoomCode() {
    const code = "ROOM-" + Math.floor(100 + Math.random() * 900);
    document.getElementById("lobby-room-code").innerText = code;
}

// --- ONLINE MULTIPLAYER ACTIONS & AJAX LOOP ---

function createOnlineRoom() {
    const hostNameInput = document.getElementById("online-host-name");
    const name = hostNameInput.value.trim() || "ครูผู้สอน";
    gameState.playerName = name;
    gameState.playerAvatar = document.querySelector(".avatar-option.active").getAttribute("data-avatar") || "👨‍🚀";
    gameState.isHost = true;

    fetch(`api.php?action=create&gameMode=${gameState.gameMode}&subjectKey=${gameState.subjectKey}`)
        .then(r => r.json())
        .then(data => {
            if (data.success) {
                gameState.roomCode = data.roomCode;
                joinOnlineRoomDirect(data.roomCode, name, gameState.playerAvatar);
            } else {
                alert("เกิดข้อผิดพลาดในการสร้างห้อง: " + data.error);
            }
        })
        .catch(err => {
            console.error(err);
            alert("ไม่สามารถติดต่อเซิร์ฟเวอร์ PHP ได้ กรุณาเปิดใช้งาน XAMPP!");
        });
}

function joinOnlineRoom() {
    const nameInput = document.getElementById("online-join-name");
    const codeInput = document.getElementById("online-join-code");

    const name = nameInput.value.trim() || "นักเรียนจอย";
    const code = codeInput.value.trim().toUpperCase();

    if (!code) {
        alert("กรุณาระบุรหัสห้องของเพื่อนก่อนเข้าร่วมครับ!");
        return;
    }

    gameState.playerName = name;
    gameState.playerAvatar = document.querySelector(".avatar-option.active").getAttribute("data-avatar") || "👨‍🚀";
    gameState.isHost = false;

    joinOnlineRoomDirect(code, name, gameState.playerAvatar);
}

function joinOnlineRoomDirect(code, name, avatar) {
    fetch(`api.php?action=join&roomCode=${code}&playerId=${gameState.playerId}&playerName=${encodeURIComponent(name)}&playerAvatar=${encodeURIComponent(avatar)}`)
        .then(r => r.json())
        .then(data => {
            if (data.success) {
                gameState.roomCode = code;
                
                // Show online lobby waiting panel
                document.getElementById("online-room-code-val").innerText = code;
                document.getElementById("online-lobby-wait").classList.remove("hidden");
                document.getElementById("host-setup-panel").classList.add("hidden");
                document.getElementById("join-setup-panel").classList.add("hidden");
                
                // Display IP Address tip to players
                const ipDisplay = document.getElementById("lan-ip-display");
                const currentHost = window.location.hostname || "localhost";
                ipDisplay.innerText = `http://${currentHost}:8088/index.html`;

                renderOnlineLobby(data.room);

                // Start polling state
                if (gameState.onlinePollInterval) clearInterval(gameState.onlinePollInterval);
                gameState.onlinePollInterval = setInterval(pollOnlineRoom, 1500);
            } else {
                alert("ไม่สามารถเข้าร่วมห้องเรียน: " + data.error);
            }
        })
        .catch(err => {
            console.error(err);
            alert("ข้อผิดพลาดเครือข่าย: ไม่สามารถจอยห้องได้");
        });
}

function renderOnlineLobby(room) {
    const list = document.getElementById("online-lobby-players");
    list.innerHTML = "";
    
    room.players.forEach(p => {
        const card = document.createElement("div");
        card.className = "lobby-toggle-card active";
        card.innerHTML = `
            <h4>${p.avatar} ${p.name}</h4>
            <p>${p.id === gameState.playerId ? "(ตัวคุณ)" : "ผู้เรียนร่วม"}</p>
        `;
        list.appendChild(card);
    });

    document.getElementById("online-player-count").innerText = room.players.length;

    // Toggle start game button visibility for Host
    const startBtn = document.getElementById("btn-start-online-game");
    const waitMsg = document.getElementById("online-wait-msg");

    if (gameState.isHost) {
        if (room.players.length >= 3) {
            startBtn.classList.remove("hidden");
            waitMsg.classList.add("hidden");
        } else {
            startBtn.classList.add("hidden");
            waitMsg.classList.remove("hidden");
            waitMsg.innerText = "กำลังรอเพื่อนร่วมจอยในห้องเรียนให้ครบ 3 คน...";
        }
    } else {
        startBtn.classList.add("hidden");
        waitMsg.classList.remove("hidden");
        waitMsg.innerText = "กำลังรอผู้สร้างห้องเรียน (Host) กดปุ่มเริ่มบทเรียน...";
    }
}

function startOnlineGameSession() {
    fetch(`api.php?action=start_game&roomCode=${gameState.roomCode}`)
        .then(r => r.json())
        .then(d => {
            if (!d.success) alert(d.error);
        });
}

function pollOnlineRoom() {
    if (!gameState.roomCode) return;

    fetch(`api.php?action=poll&roomCode=${gameState.roomCode}`)
        .then(r => r.json())
        .then(data => {
            if (data.success) {
                const room = data.room;
                syncOnlineGameState(room);
            }
        })
        .catch(err => console.warn("Polling fail: ", err));
}

function syncOnlineGameState(room) {
    gameState.gameMode = room.gameMode;
    gameState.subjectKey = room.subjectKey;
    gameState.roundNumber = room.roundNumber;
    gameState.currentQuestionIndex = room.currentQuestionIndex;
    gameState.teamScore = room.teamScore;
    gameState.players = room.players;

    // Update Scores
    document.getElementById("dash-score-val").innerText = `${room.teamScore} XP (รอบ ${room.roundNumber}/3)`;

    // Check Sync Chat messages
    if (room.chats && room.chats.length > gameState.chatCount) {
        const chatMessagesDiv = document.getElementById("chat-messages");
        chatMessagesDiv.innerHTML = "";
        room.chats.forEach(msg => {
            const isSystem = msg.type.includes("system");
            const messageElement = document.createElement("div");
            messageElement.className = "chat-msg " + msg.type;
            
            if (isSystem) {
                messageElement.innerText = msg.text;
            } else {
                const meta = document.createElement("span");
                meta.className = "chat-player";
                meta.innerText = msg.sender + ": ";
                
                const text = document.createElement("div");
                text.className = "chat-text";
                text.innerText = msg.text;
                
                messageElement.appendChild(meta);
                messageElement.appendChild(text);
            }
            chatMessagesDiv.appendChild(messageElement);
        });
        chatMessagesDiv.scrollTop = chatMessagesDiv.scrollHeight;
        gameState.chatCount = room.chats.length;
    }

    // --- GAME SCREEN TRANSITION SYNCHRONIZER ---
    const activeScreen = document.querySelector(".screen.active");

    if (room.status === "lobby") {
        if (activeScreen.id !== "start-screen") {
            showScreen("start-screen");
        }
        renderOnlineLobby(room);
    } 
    else if (room.status === "revealing") {
        if (activeScreen.id !== "role-reveal-screen") {
            showScreen("role-reveal-screen");
            
            document.getElementById("local-pass-device-prompt").classList.add("hidden");
            document.getElementById("role-scanner-box").classList.remove("hidden");
            document.getElementById("role-reveal-card").classList.add("hidden");

            setTimeout(() => {
                AudioSynth.playAlarm();
                document.getElementById("role-scanner-box").classList.add("hidden");
                
                const me = room.players.find(p => p.id === gameState.playerId);
                renderSecretCard(me);
                
                document.getElementById("btn-start-game").classList.remove("hidden");
                document.getElementById("online-reveal-wait-msg").classList.add("hidden");
            }, 2000);
        }
    } 
    else if (room.status === "learning") {
        if (activeScreen.id !== "game-screen" || gameState.phase !== "LEARNING") {
            showScreen("game-screen");
            loadRoundSessionOnline(room);
        }
    } 
    else if (room.status === "debate") {
        if (gameState.phase !== "DEBATE") {
            gameState.phase = "DEBATE";
            document.getElementById("dash-phase-val").innerText = "ช่วงวิเคราะห์และอภิปราย";
            document.getElementById("dash-phase-val").className = "dash-val font-accent text-pulse neon-text-amber";
            AudioSynth.playAlarm();

            document.getElementById("quiz-container").classList.remove("active");
            document.getElementById("local-desc-entry-panel").classList.remove("active");
            document.getElementById("online-wait-actions-box").classList.add("hidden");
            document.getElementById("voting-container").classList.add("active");

            const resultsBox = document.getElementById("round-results-summary");
            const descBoard = document.getElementById("local-descriptions-board");
            const descList = document.getElementById("local-desc-list");

            if (room.gameMode === "spy") {
                resultsBox.innerHTML = `
                    <p class="neon-text-green">💡 บันทึกคำอธิบายจากเพื่อนทุกคนสำเร็จแล้ว!</p>
                    <p>กรุณาตรวจสอบประโยคความหมายอ้อมด้านล่าง ค้นหาคนที่มีคำต่าง (สปาย) แล้วทำการถกเถียง</p>
                `;
                descBoard.classList.remove("hidden");
                descList.innerHTML = "";

                room.players.forEach(p => {
                    if (p.status !== "active") return;

                    const card = document.createElement("div");
                    card.className = "local-desc-card";

                    const meta = document.createElement("div");
                    meta.className = "desc-player-meta";
                    meta.innerText = `${p.avatar} ${p.name}:`;

                    const text = document.createElement("div");
                    text.className = "desc-text";
                    text.innerText = room.clues[p.id] || "(ไม่มีคำอธิบาย)";

                    card.appendChild(meta);
                    card.appendChild(text);
                    descList.appendChild(card);
                });
            } else {
                descBoard.classList.add("hidden");
                
                const qData = SCENARIOS[room.subjectKey].questions[room.currentQuestionIndex];
                let correct = 0;
                let wrong = 0;
                
                room.players.forEach(p => {
                    if (p.status !== "active") return;
                    const ans = room.answers[p.id];
                    if (ans === qData.correctAnswer) correct++;
                    else wrong++;
                });

                resultsBox.innerHTML = `
                    <p class="neon-text-amber">🔎 ข้อมูลการประเมินรอบคีย์ส่งข้อมูล:</p>
                    <p>คำตอบที่ถูกต้องคือ: ข้อ ${qData.correctAnswer}</p>
                    <p>ถูกต้อง: <span class="neon-text-green">${correct} คน</span> | บิดเบือน/ผิดพลาด: <span class="neon-text-magenta">${wrong} คน</span></p>
                `;
            }

            const hostControls = document.getElementById("host-phase-controls");
            if (gameState.isHost) {
                hostControls.classList.remove("hidden");
            } else {
                hostControls.classList.add("hidden");
            }
        }
    } 
    else if (room.status === "voting") {
        if (gameState.phase !== "VOTING") {
            gameState.phase = "VOTING";
            document.getElementById("dash-phase-val").innerText = "โหวตคัดกรองสปาย";
            document.getElementById("dash-phase-val").className = "dash-val font-accent text-pulse neon-text-magenta";
            AudioSynth.playAlarm();

            document.getElementById("online-wait-actions-box").classList.add("hidden");
            document.getElementById("host-phase-controls").classList.add("hidden");
            document.getElementById("local-descriptions-board").classList.add("hidden");

            renderVotingGridOnline(room);
        }
    } 
    else if (room.status === "gameover") {
        if (activeScreen.id !== "result-screen") {
            clearInterval(gameState.onlinePollInterval);
            gameState.onlinePollInterval = null;
            endGameSessionOnline(room);
        }
    }
}

function loadRoundSessionOnline(room) {
    gameState.phase = "LEARNING";
    gameState.playerChoice = null;
    
    document.getElementById("dash-phase-val").innerText = "ช่วงส่งรหัสลับทำภารกิจ";
    document.getElementById("dash-phase-val").className = "dash-val font-accent text-pulse neon-text-blue";

    document.getElementById("voting-container").classList.remove("active");
    document.getElementById("online-wait-actions-box").classList.add("hidden");
    document.getElementById("online-vote-wait-box").classList.add("hidden");

    const me = room.players.find(p => p.id === gameState.playerId);

    if (room.gameMode === "spy") {
        document.getElementById("quiz-container").classList.remove("active");
        document.getElementById("local-desc-entry-panel").classList.add("active");

        document.getElementById("local-desc-player-prompt").innerHTML = `ถึงตาคุณ: <strong class="neon-text-green">${me.name}</strong>`;
        
        const spyCat = SPY_CATEGORIES[room.subjectKey];
        const itemObj = spyCat.items[room.currentQuestionIndex];

        document.getElementById("local-desc-emoji").innerText = itemObj.imageEmoji || "✏️";
        document.getElementById("local-desc-emoji").style.background = itemObj.imageGradient || "linear-gradient(135deg, #00d2ff 0%, #0055ff 100%)";
        document.getElementById("local-desc-category").innerText = itemObj.category;
        document.getElementById("local-secret-word-val").innerText = me.word;
        
        const input = document.getElementById("local-desc-input");
        input.value = "";
        input.disabled = false;
        document.getElementById("btn-submit-local-desc").disabled = false;
    } else {
        document.getElementById("local-desc-entry-panel").classList.remove("active");
        document.getElementById("quiz-container").classList.add("active");

        const qData = SCENARIOS[room.subjectKey].questions[room.currentQuestionIndex];
        
        document.getElementById("trivia-easy-image-card").classList.add("hidden");
        document.getElementById("quest-label").innerText = `โจทย์ข้อคำถามที่ ${room.roundNumber}`;
        document.getElementById("question-text").innerText = qData.question;

        const optionBtns = document.querySelectorAll(".option-btn");
        optionBtns.forEach((btn, i) => {
            btn.classList.remove("selected", "disabled");
            btn.style.display = "flex";
            btn.setAttribute("data-key", qData.options[i].key);
            btn.querySelector(".option-key").innerText = qData.options[i].key;
            btn.querySelector(".option-content").innerText = qData.options[i].text;
        });

        document.getElementById("btn-knowledge-pass").disabled = false;
        document.getElementById("btn-role-power").disabled = false;
        
        document.getElementById("knowledge-pass-content").classList.add("hidden");
        document.getElementById("role-power-clue").classList.add("hidden");

        const sabotageWrapper = document.getElementById("sabotage-actions-wrapper");
        if (me.side === "disturber") {
            sabotageWrapper.classList.remove("hidden");
            document.getElementById("btn-sabotage-hack").disabled = false;
            document.getElementById("btn-sabotage-destroy").disabled = false;
        } else {
            sabotageWrapper.classList.add("hidden");
        }
    }
}

function renderVotingGridOnline(room) {
    const me = room.players.find(p => p.id === gameState.playerId);
    const grid = document.getElementById("players-vote-grid");
    grid.innerHTML = "";

    document.getElementById("quiz-container").classList.remove("active");
    document.getElementById("local-desc-entry-panel").classList.remove("active");
    document.getElementById("voting-container").classList.add("active");

    const isAlreadyVoted = room.votes[gameState.playerId] !== undefined;

    if (isAlreadyVoted) {
        document.getElementById("online-vote-wait-box").classList.remove("hidden");
    } else {
        document.getElementById("online-vote-wait-box").classList.add("hidden");
    }

    room.players.forEach(p => {
        if (p.status !== "active") return;

        const card = document.createElement("div");
        card.className = "vote-card glass-card";
        if (p.id === gameState.playerId) card.className += " disabled";

        const av = document.createElement("span");
        av.className = "vote-avatar";
        av.innerText = p.avatar;

        const name = document.createElement("div");
        name.className = "vote-name";
        name.innerText = p.name;

        card.appendChild(av);
        card.appendChild(name);

        if (p.id !== gameState.playerId && !isAlreadyVoted) {
            const btn = document.createElement("button");
            btn.className = "cyber-btn small red";
            btn.innerText = "โหวตชี้ตัว";
            btn.onclick = () => {
                AudioSynth.playSelect();
                sendOnlineVote(p.id);
            };
            card.appendChild(btn);
        } else if (p.id === gameState.playerId) {
            const label = document.createElement("span");
            label.className = "neon-text-blue";
            label.innerText = "(ตัวคุณ)";
            card.appendChild(label);
        }

        grid.appendChild(card);
    });

    const skipBtn = document.getElementById("btn-skip-vote");
    if (isAlreadyVoted) {
        skipBtn.style.display = "none";
    } else {
        skipBtn.style.display = "block";
    }
}

function sendOnlineAction(val) {
    fetch(`api.php?action=submit_action&roomCode=${gameState.roomCode}&playerId=${gameState.playerId}&value=${encodeURIComponent(val)}`)
        .then(r => r.json())
        .then(d => {
            if (!d.success) alert(d.error);
        });
}

function sendOnlineVote(targetId) {
    fetch(`api.php?action=submit_vote&roomCode=${gameState.roomCode}&playerId=${gameState.playerId}&targetId=${targetId}`)
        .then(r => r.json())
        .then(d => {
            if (d.success) {
                document.getElementById("online-vote-wait-box").classList.remove("hidden");
                fetch(`api.php?action=poll&roomCode=${gameState.roomCode}`)
                    .then(r2 => r2.json())
                    .then(d2 => {
                        if (d2.success) renderVotingGridOnline(d2.room);
                    });
            } else {
                alert(d.error);
            }
        });
}

function triggerOnlineVotingPhase() {
    fetch(`api.php?action=start_voting&roomCode=${gameState.roomCode}`)
        .then(r => r.json())
        .then(d => {
            if (!d.success) alert(d.error);
        });
}

function handlePlayerChatOnline() {
    const input = document.getElementById("chat-input");
    const text = input.value.trim();
    if (!text) return;

    input.value = "";
    let isClean = true;
    let cens = text;

    BLOCKED_WORDS.forEach(word => {
        const r = new RegExp(word, "gi");
        if (r.test(text)) {
            isClean = false;
            cens = cens.replace(r, "****");
        }
    });

    if (!isClean) {
        AudioSynth.playFail();
        gameState.cyberSafetyScore = Math.max(0, gameState.cyberSafetyScore - 20);
        
        const warning = document.getElementById("cyber-warning");
        warning.classList.remove("hidden");
        setTimeout(() => warning.classList.add("hidden"), 3000);
        return;
    }

    AudioSynth.playSelect();

    fetch(`api.php?action=send_chat&roomCode=${gameState.roomCode}&sender=${encodeURIComponent(gameState.playerAvatar + ' ' + gameState.playerName)}&text=${encodeURIComponent(cens)}&type=user`)
        .then(r => r.json())
        .then(d => {
            if (!d.success) alert(d.error);
        });
}

function endGameSessionOnline(room) {
    showScreen("result-screen");

    const resTitle = document.getElementById("game-result-title");
    const resSub = document.getElementById("game-result-subtitle");

    const totalDisturbers = room.players.filter(p => p.side === "disturber").length;
    const eliminatedDisturbers = room.players.filter(p => p.side === "disturber" && p.status === "eliminated").length;

    let bonus = eliminatedDisturbers * 50;
    const finalTeamXP = room.teamScore + bonus;

    document.getElementById("final-team-score").innerText = `${finalTeamXP} XP`;
    document.getElementById("final-eliminated-mafia").innerText = `${eliminatedDisturbers} / ${totalDisturbers} คน`;
    document.getElementById("final-bonus-score").innerText = `+${bonus} XP`;
    
    const progress = Math.min(100, Math.floor((finalTeamXP / 350) * 100));
    document.getElementById("final-team-progress").style.width = `${progress}%`;
    document.getElementById("final-team-progress-text").innerText = `${progress}%`;

    const me = room.players.find(p => p.id === gameState.playerId);
    document.getElementById("final-player-avatar").innerText = me.avatar;
    document.getElementById("final-player-name").innerText = me.name;

    const isEasy = room.gameMode === "spy";
    const roleName = isEasy 
        ? (me.side === "learner" ? "นักอธิบายคำตรง" : "สปายคำศัพท์ต่าง")
        : SCENARIOS[room.subjectKey].roles[me.role].name;
    const sideName = me.side === "learner" ? "ฝ่ายเรียนรู้" : "ฝ่ายสปาย/บิดเบือน";
    
    document.getElementById("final-player-role").innerText = `บทบาท: ${roleName} (${sideName})`;

    document.getElementById("final-accuracy-val").innerText = `คำนวณเรียบร้อย`;
    document.getElementById("final-participation-val").innerText = `${gameState.participationScore}/100`;
    document.getElementById("final-safety-val").innerText = `สมบูรณ์ (${gameState.cyberSafetyScore}%)`;
    document.getElementById("final-personal-score").innerText = `${room.teamScore} XP`;

    let feedback = "";
    if (room.reason === "learner_victory") {
        AudioSynth.playSuccess();
        resTitle.innerText = "MISSION SUCCESS";
        resTitle.className = "logo-glitch neon-text-green";
        resSub.innerText = "ภารกิจสมบูรณ์: ฝ่ายเรียนรู้สามารถสืบหาคัดกรอง และกำจัดภัยบิดเบือนสำเร็จ!";
        feedback = "ความสามัคคีสร้างความแข็งแกร่ง! ห้องเรียนของคุณวิเคราะห์คำอธิบายความหมายอ้อม ได้ยอดเยี่ยม";
    } else {
        AudioSynth.playFail();
        resTitle.innerText = "MISSION FAILED";
        resTitle.className = "logo-glitch neon-text-magenta";
        resSub.innerText = "ภารกิจล้มเหลว: สปายบ่อนทำลายหลบหนี หรือคะแนนเสถียรภาพเสียหายเกินขีดจำกัด!";
        feedback = "สปาย/ผู้ก่อกวนซ่อนตัวได้แนบเนียนมาก พยายามตั้งใจจับตาดูความเพี้ยนในคำใบ้ครั้งต่อไปนะ";
    }
    
    document.getElementById("personal-feedback-text").innerText = feedback;

    const list = document.getElementById("players-reveal-list");
    list.innerHTML = "";

    room.players.forEach(p => {
        const card = document.createElement("div");
        card.className = "reveal-card glass-card";
        if (p.id === gameState.playerId) card.className += " user-self";

        const av = document.createElement("span");
        av.className = "reveal-avatar";
        av.innerText = p.avatar;

        const name = document.createElement("div");
        name.className = "reveal-name";
        name.innerText = p.name;

        const role = document.createElement("span");
        role.className = `reveal-role ${p.side}`;
        
        const textLabel = isEasy 
            ? (p.side === "learner" ? "คำตรง" : "สปาย") 
            : SCENARIOS[room.subjectKey].roles[p.role].name;
            
        role.innerText = textLabel;

        const stat = document.createElement("div");
        stat.className = `reveal-status ${p.status === "active" ? "success" : "fail"}`;
        stat.innerText = p.status === "active" ? "มีชีวิตรอด" : "ถูกคัดออก ❌";

        card.appendChild(av);
        card.appendChild(name);
        card.appendChild(role);
        card.appendChild(stat);
        list.appendChild(card);
    });

    const restartBtn = document.getElementById("btn-restart-game");
    if (gameState.isHost) {
        restartBtn.style.display = "block";
    } else {
        restartBtn.style.display = "none";
    }
}

function restartOnlineGame() {
    fetch(`api.php?action=restart&roomCode=${gameState.roomCode}`)
        .then(r => r.json())
        .then(d => {
            if (d.success) {
                document.getElementById("online-reveal-wait-msg").classList.add("hidden");
                document.getElementById("online-wait-actions-box").classList.add("hidden");
                document.getElementById("online-vote-wait-box").classList.add("hidden");
                
                gameState.chatCount = 0;
                document.getElementById("chat-messages").innerHTML = "";

                if (gameState.onlinePollInterval) clearInterval(gameState.onlinePollInterval);
                gameState.onlinePollInterval = setInterval(pollOnlineRoom, 1500);
            } else {
                alert(d.error);
            }
        });
}

// --- SETUP SESSION & ROLE GENERATOR ---
function initLobbySession() {
    // Configure players based on Lobby type
    if (gameState.lobbyType === "single") {
        const nameInput = document.getElementById("player-name").value.trim();
        if (nameInput) gameState.playerName = nameInput;
        
        // Single player assign
        const isSpy = gameState.gameMode === "spy";
        let playerRole, playerSide;
        
        if (isSpy) {
            playerRole = Math.random() < 0.35 ? "distorter" : "detective";
            playerSide = playerRole === "distorter" ? "disturber" : "learner";
        } else {
            // Trivia random
            const sides = ["learner", "learner", "learner", "disturber", "disturber"].sort(() => 0.5 - Math.random());
            playerSide = sides.pop();
            if (playerSide === "learner") {
                playerRole = ["detective", "math", "biology"][Math.floor(Math.random() * 3)];
            } else {
                playerRole = ["distorter", "hacker", "destroyer"][Math.floor(Math.random() * 3)];
            }
        }

        gameState.playerRole = playerRole;
        gameState.playerSide = playerSide;

        // Create Bots
        const rolesPool = isSpy 
            ? ["detective", "detective", "detective", "distorter"] 
            : ["detective", "math", "biology", "distorter", "hacker", "destroyer"];
            
        // Filter out player's role
        const index = rolesPool.indexOf(playerRole);
        if (index > -1) rolesPool.splice(index, 1);
        
        const shuffledRoles = rolesPool.sort(() => 0.5 - Math.random());

        gameState.bots = BOT_PROFILES.map((profile, i) => {
            const side = (shuffledRoles[i] === "distorter" || shuffledRoles[i] === "hacker" || shuffledRoles[i] === "destroyer") ? "disturber" : "learner";
            return {
                ...profile,
                role: shuffledRoles[i] || "detective",
                side: side,
                status: "alive",
                lastChoice: null,
                suspicion: {}
            };
        });

        gameState.players = [
            {
                id: "player",
                name: gameState.playerName,
                avatar: gameState.playerAvatar,
                role: gameState.playerRole,
                side: gameState.playerSide,
                status: "alive"
            },
            ...gameState.bots
        ];

        gameState.revealIndex = 1; // Completed for singleplayer
        showScreen("role-reveal-screen");
        document.getElementById("local-pass-device-prompt").classList.add("hidden");
        document.getElementById("role-scanner-box").classList.remove("hidden");
        document.getElementById("role-reveal-card").classList.add("hidden");

        setTimeout(() => {
            AudioSynth.playAlarm();
            document.getElementById("role-scanner-box").classList.add("hidden");
            renderSecretCard(gameState.players[0]);
        }, 2000);

    } else {
        // Local multiplayer Pass & Play Room setup
        const inputs = document.querySelectorAll(".local-player-name");
        const names = [];
        inputs.forEach(ip => {
            if (ip.value.trim()) names.push(ip.value.trim());
        });

        const count = names.length;
        // Assign roles/words
        // We always have 1 spy/disturber if count <= 4, and 1 or 2 if count === 5
        const spyCount = count === 5 ? (Math.random() < 0.5 ? 2 : 1) : 1;
        const playerSides = [];
        for (let i = 0; i < count - spyCount; i++) playerSides.push("learner");
        for (let i = 0; i < spyCount; i++) playerSides.push("disturber");
        playerSides.sort(() => 0.5 - Math.random());

        const isSpy = gameState.gameMode === "spy";
        const triviaRolesList = ["detective", "math", "biology"];
        const triviaDistList = ["distorter", "hacker", "destroyer"];

        gameState.players = names.map((name, i) => {
            const side = playerSides[i];
            let role = "detective";
            if (side === "learner") {
                role = isSpy ? "detective" : triviaRolesList[i % 3];
            } else {
                role = isSpy ? "distorter" : triviaDistList[i % 3];
            }
            
            return {
                id: `local_p_${i}`,
                name: name,
                avatar: ["👨‍🚀", "🕵️", "👩‍💻", "🤖", "🦊"][i % 5],
                role: role,
                side: side,
                status: "alive"
            };
        });

        gameState.revealIndex = 0;
        showScreen("role-reveal-screen");
        promptLocalPlayerPass();
    }
}

// Pass Device prompt overlay
function promptLocalPlayerPass() {
    AudioSynth.playAlarm();
    
    const activePlayer = gameState.players[gameState.revealIndex];
    document.getElementById("pass-player-name").innerText = activePlayer.name;
    
    document.getElementById("local-pass-device-prompt").classList.remove("hidden");
    document.getElementById("role-scanner-box").classList.add("hidden");
    document.getElementById("role-reveal-card").classList.add("hidden");
}

function showIndividualSecret() {
    document.getElementById("local-pass-device-prompt").classList.add("hidden");
    const scanner = document.getElementById("role-scanner-box");
    scanner.classList.remove("hidden");

    setTimeout(() => {
        AudioSynth.playSuccess();
        scanner.classList.add("hidden");
        const activePlayer = gameState.players[gameState.revealIndex];
        renderSecretCard(activePlayer);
        gameState.revealIndex++;
    }, 1800);
}

function renderSecretCard(playerObj) {
    const card = document.getElementById("role-reveal-card");
    card.classList.remove("hidden");

    // Flip card animation
    card.classList.remove("reveal-anim");
    void card.offsetWidth; // force reflow
    card.classList.add("reveal-anim");

    // Color the panel based on role
    const panel = card.closest(".glass-card") || card.parentElement;
    panel.classList.remove("role-reveal-card-bg-learner", "role-reveal-card-bg-disturber");
    if (playerObj.side === "learner") {
        panel.classList.add("role-reveal-card-bg-learner");
    } else {
        panel.classList.add("role-reveal-card-bg-disturber");
    }

    const roleIcon = document.getElementById("role-icon");
    const roleTeamTag = document.getElementById("role-team-tag");
    const roleName = document.getElementById("role-name");
    const roleDesc = document.getElementById("role-description");
    const rolePower = document.getElementById("role-power-card");
    
    // Easy mode specific displays
    const easyImgWrapper = document.getElementById("easy-mode-image-container");
    const easyWordBox = document.getElementById("easy-secret-word-box");

    const isEasy = gameState.gameMode === "spy";
    const currentSubject = SCENARIOS[gameState.subjectKey];

    // Configure display card
    if (playerObj.side === "learner") {
        roleTeamTag.className = "team-tag learner";
        roleTeamTag.innerText = "ฝ่ายผู้เรียนรู้ (ฝ่ายดี)";
        roleIcon.innerText = getRoleEmoji(playerObj.role);
    } else {
        roleTeamTag.className = "team-tag disturber";
        roleTeamTag.innerText = isEasy ? "ฝ่ายสปาย (คำต่าง)" : "ฝ่ายผู้ก่อกวน (ฝ่ายร้าย)";
        roleIcon.innerText = "😈";
    }

    if (isEasy) {
        // SPY WORD MODE RENDER
        roleName.innerText = playerObj.side === "learner" ? "นักอธิบายคำตรง" : "สปายคำศัพท์ต่าง";
        roleDesc.innerText = playerObj.side === "learner" 
            ? "ร่วมทีมอธิบายคำใบ้ลับของคุณทางอ้อม และสืบหาคนที่มีสิทธิได้คำไม่เหมือนคนอื่น!"
            : "คุณคือสปายเดี่ยวที่ได้คำคล้ายคนอื่น พยายามจับประเด็นแล้วเนียนตอบเนียนเขียนไม่ให้โดนจับได้!";
            
        rolePower.classList.add("hidden");
        easyImgWrapper.classList.remove("hidden");
        easyWordBox.classList.remove("hidden");

        // Load the spy card item details
        const spyCat = SPY_CATEGORIES[gameState.subjectKey];
        const itemObj = spyCat.items[gameState.currentQuestionIndex];
        
        document.getElementById("easy-item-illustration").innerText = itemObj.imageEmoji;
        document.getElementById("easy-item-illustration").style.background = itemObj.imageGradient;
        document.getElementById("easy-item-category").innerText = itemObj.category;

        const secretWord = playerObj.side === "learner" ? itemObj.learnerWord : itemObj.disturberWord;
        document.getElementById("easy-secret-word").innerText = secretWord;

    } else {
        // TRIVIA MODE RENDER
        rolePower.classList.remove("hidden");
        easyImgWrapper.classList.add("hidden");
        easyWordBox.classList.add("hidden");

        const details = currentSubject.roles[playerObj.role];
        roleName.innerText = details.name;
        roleDesc.innerText = playerObj.side === "learner" 
            ? "ช่วยกันแก้ข้อมูลและคลิกเลือกตอบคำถามวิชาการข้อที่ถูกต้องพร้อมกัน!" 
            : "ปั่นกระแสป้อนข้อความลวง และแฮก/ลบล้างคำตอบถูกต้องของเพื่อนร่วมชั้น!";
        document.getElementById("role-power-text").innerText = details.power;
    }
}

function getRoleEmoji(role) {
    switch (role) {
        case 'detective': return "🕵️";
        case 'math': return "🧮";
        case 'biology': return "🌿";
        case 'distorter': return "🤥";
        case 'hacker': return "💻";
        case 'destroyer': return "💥";
        default: return "👤";
    }
}

// --- START GAME SESSION ---
function startGameSession() {
    showScreen("game-screen");

    const isEasy = gameState.gameMode === "spy";
    const isLocal = gameState.lobbyType === "local";

    // Setup active client visual cues
    if (isLocal) {
        document.getElementById("dash-role-val").innerText = isEasy ? "สปายคล้ายคำ (กลุ่ม)" : "ถกเถียงกลุ่มหลัก";
        document.getElementById("dash-role-val").className = "dash-val font-accent neon-text-amber";
        document.getElementById("chat-title-tag").innerText = "ระบบบันทึกความปลอดภัยห้องเรียน (Activity Logs)";
        document.getElementById("chat-input-wrapper").classList.add("hidden"); // local has no chat input
        
        // Hide default single player sabotage panels
        document.getElementById("sabotage-actions-wrapper").classList.add("hidden");
    } else {
        // Single player HUD setup
        if (isEasy) {
            // Spy Word mode — don't use SCENARIOS (spy subjects not in SCENARIOS)
            const spyRoleName = gameState.playerSide === "learner" ? "นักอธิบายคำตรง" : "สปายคำศัพท์ต่าง";
            document.getElementById("dash-role-val").innerText = spyRoleName;
        } else {
            document.getElementById("dash-role-val").innerText = SCENARIOS[gameState.subjectKey].roles[gameState.playerRole].name;
        }
        if (gameState.playerSide === 'learner') {
            document.getElementById("dash-role-val").className = "dash-val font-accent neon-text-blue";
        } else {
            document.getElementById("dash-role-val").className = "dash-val font-accent neon-text-magenta";
        }
        document.getElementById("chat-title-tag").innerText = "ระบบสื่อสารห้องอภิปรายย่อย (Cyber Chat Terminal)";
        document.getElementById("chat-input-wrapper").classList.remove("hidden");

        const sabotageWrapper = document.getElementById("sabotage-actions-wrapper");
        if (gameState.playerSide === 'disturber') {
            sabotageWrapper.classList.remove("hidden");
            document.getElementById("btn-role-power").innerText = isEasy ? "🤫 คำสั่งลวงของคุณ" : "🤥 คำสั่งลวงของคุณ";
        } else {
            sabotageWrapper.classList.add("hidden");
        }
    }

    gameState.currentQuestionIndex = 0;
    gameState.roundNumber = 1;
    gameState.teamScore = 100;
    gameState.playerPowerUsed = false;
    gameState.knowledgePassUsed = false;

    loadRoundSession();
}

// --- LOAD SESSION ROUNDS ---
function loadRoundSession() {
    gameState.phase = "LEARNING";
    gameState.playerChoice = null;
    gameState.playerHacked = false;
    gameState.hackedPlayersThisRound = [];
    gameState.destroyedAnswerThisRound = null;
    gameState.localCluesLog = {};
    gameState.answersLog = {};

    document.getElementById("dash-phase-val").innerText = "ช่วงรวบรวมคำใบ้/ทำภารกิจ";
    document.getElementById("dash-score-val").innerText = `${gameState.teamScore} XP (รอบ ${gameState.roundNumber}/3)`;
    
    // Close hints boxes
    document.getElementById("knowledge-pass-content").classList.add("hidden");
    document.getElementById("role-power-clue").classList.add("hidden");

    // Check Lobby Type Loop
    if (gameState.lobbyType === "local") {
        // Reset local turn
        gameState.activeDescIndex = 0;
        startLocalPlayerTurn();
    } else {
        // Single player game load
        document.getElementById("quiz-container").classList.add("active");
        document.getElementById("local-desc-entry-panel").classList.remove("active");
        document.getElementById("voting-container").classList.remove("active");

        // currentSubject is only valid for trivia mode (spy uses SPY_CATEGORIES)
        const currentSubject = gameState.gameMode !== "spy" ? SCENARIOS[gameState.subjectKey] : null;
        
        if (gameState.gameMode === "spy") {
            // Easy Mode single player setup
            document.getElementById("trivia-easy-image-card").classList.remove("hidden");
            
            const spyCat = SPY_CATEGORIES[gameState.subjectKey];
            const itemObj = spyCat.items[gameState.currentQuestionIndex];
            
            document.getElementById("trivia-easy-emoji").innerText = itemObj.imageEmoji;
            document.getElementById("trivia-easy-emoji").style.background = itemObj.imageGradient;
            document.getElementById("trivia-easy-category").innerText = itemObj.category;

            document.getElementById("quest-label").innerText = `หมวดหมู่ทายคำ: ${itemObj.category}`;
            document.getElementById("question-text").innerText = `ทายซิ! คำศัพท์ปริศนาด้านบนนี้ตรงกับคำภาษาไทยข้อใด?`;

            const optionBtns = document.querySelectorAll(".option-btn");
            const choices = [itemObj.learnerWord, itemObj.disturberWord, "สมุดเขียน", "ไม้หนีบ"].sort(() => 0.5 - Math.random());
            optionBtns.forEach((btn, i) => {
                btn.classList.remove("selected", "disabled");
                btn.style.display = "flex";
                btn.setAttribute("data-key", choices[i] === itemObj.learnerWord ? "A" : choices[i] === itemObj.disturberWord ? "B" : "C");
                btn.querySelector(".option-key").innerText = String.fromCharCode(65 + i);
                btn.querySelector(".option-content").innerText = choices[i];
            });

            // Store spy question data in gameState (NOT modifying SCENARIOS which would crash)
            gameState._spyQData = {
                id: gameState.currentQuestionIndex + 1,
                question: "ทายศัพท์ภาพ",
                correctAnswer: "A",  // learnerWord
                distortedAnswer: "B", // disturberWord
                knowledgePass: `คำอธิบาย: '${itemObj.learnerWord}' คือคำที่ถูกต้อง ส่วน '${itemObj.disturberWord}' คือคำของสปาย`,
                distorterClue: `จงโน้มน้าวเพื่อนๆ ว่าสิ่งนี้คือ '${itemObj.disturberWord}' แทนที่จะเป็น '${itemObj.learnerWord}'`,
                options: [
                    { key: "A", text: itemObj.learnerWord },
                    { key: "B", text: itemObj.disturberWord }
                ]
            };

            // Assign Bot Deceptions
            gameState.bots.forEach(b => {
                b.lastChoice = b.side === "learner" ? "A" : "B";
                gameState.answersLog[b.id] = b.lastChoice;
            });

        } else {
            // Trivia Mode single player setup
            document.getElementById("trivia-easy-image-card").classList.add("hidden");
            document.getElementById("quest-label").innerText = `โจทย์คำถามที่ ${gameState.roundNumber}`;

            const qData = currentSubject.questions[gameState.currentQuestionIndex];
            document.getElementById("question-text").innerText = qData.question;

            const optionBtns = document.querySelectorAll(".option-btn");
            optionBtns.forEach((btn, i) => {
                btn.classList.remove("selected", "disabled");
                btn.style.display = "flex";
                btn.setAttribute("data-key", qData.options[i].key);
                btn.querySelector(".option-key").innerText = qData.options[i].key;
                btn.querySelector(".option-content").innerText = qData.options[i].text;
            });

            botsChooseAnswers(qData);
        }

        appendSystemMessage(`⚙️ รอบที่ ${gameState.roundNumber}: เริ่มต้นภารกิจดาวน์โหลดโจทย์...`);
        triggerBotSabotageChance();

        startTimer(35, () => {
            if (!gameState.playerChoice) gameState.playerChoice = "A";
            endLearningPhase();
        });
    }
}

// --- LOCAL ROOM TURN BY TURN LOGIC (PASS & PLAY) ---
function startLocalPlayerTurn() {
    const activePlayer = gameState.players[gameState.activeDescIndex];
    
    // Switch panels
    document.getElementById("voting-container").classList.remove("active");
    
    if (gameState.gameMode === "spy") {
        // SPY WORD local entry
        document.getElementById("quiz-container").classList.remove("active");
        document.getElementById("local-desc-entry-panel").classList.add("active");

        // UI reminders
        document.getElementById("local-desc-player-prompt").innerHTML = `ถึงตาของ: <strong class="neon-text-amber">${activePlayer.name}</strong>`;
        
        const spyCat = SPY_CATEGORIES[gameState.subjectKey];
        const itemObj = spyCat.items[gameState.currentQuestionIndex];
        
        document.getElementById("local-desc-emoji").innerText = itemObj.imageEmoji;
        document.getElementById("local-desc-emoji").style.background = itemObj.imageGradient;
        document.getElementById("local-desc-category").innerText = itemObj.category;

        const secretWord = activePlayer.side === "learner" ? itemObj.learnerWord : itemObj.disturberWord;
        document.getElementById("local-secret-word-val").innerText = secretWord;
        
        document.getElementById("local-desc-input").value = "";
    } else {
        // TRIVIA local entry (answer trivia quiz secretly)
        document.getElementById("local-desc-entry-panel").classList.remove("active");
        document.getElementById("quiz-container").classList.add("active");

        document.getElementById("quest-label").innerText = `ตาคุณ: ${activePlayer.name} (โจทย์รอบ ${gameState.roundNumber})`;
        const qData = SCENARIOS[gameState.subjectKey].questions[gameState.currentQuestionIndex];
        document.getElementById("question-text").innerText = qData.question;
    }

    appendSystemMessage(`🔑 ถึงตา [${activePlayer.name}] ป้อนชุดข้อมูลลับ...`);
}

function submitLocalPlayerDescription() {
    const textInput = document.getElementById("local-desc-input");
    const clueText = textInput.value.trim();

    if (!clueText) {
        alert("กรุณาป้อนประโยคคำใบ้อ้อมก่อนกดยืนยันครับ!");
        return;
    }

    // Cybersecurity screening
    let isClean = true;
    BLOCKED_WORDS.forEach(badWord => {
        if (clueText.toLowerCase().includes(badWord)) isClean = false;
    });

    if (!isClean) {
        AudioSynth.playFail();
        alert("⚠️ คำอธิบายมีคำไม่เหมาะสม! ระบบล็อกเกณฑ์ศึกษาปลอดภัย ป้อนประโยคคำใบ้อื่น");
        return;
    }

    if (gameState.lobbyType === "online") {
        document.getElementById("btn-submit-local-desc").disabled = true;
        document.getElementById("local-desc-input").disabled = true;
        sendOnlineAction(clueText);
        
        // Show wait indicator
        document.getElementById("quiz-container").classList.add("active");
        document.getElementById("local-desc-entry-panel").classList.remove("active");
        document.getElementById("online-wait-actions-box").classList.remove("hidden");
    } else {
        const activePlayer = gameState.players[gameState.activeDescIndex];
        // Store clue description
        gameState.localCluesLog[activePlayer.id] = clueText;
        appendSystemMessage(`💾 [บันทึกสำเร็จ]: คำใบ้ของ ${activePlayer.name} บันทึกเข้าระบบแล้ว`);

        gameState.activeDescIndex++;
        if (gameState.activeDescIndex < gameState.players.length) {
            // Show device handover check overlay
            promptHandoverNextPlayer();
        } else {
            // Completed all local descriptions
            endLearningPhaseLocal();
        }
    }
}

function submitLocalPlayerTriviaAnswer() {
    gameState.activeDescIndex++;
    if (gameState.activeDescIndex < gameState.players.length) {
        promptHandoverNextPlayer();
    } else {
        endLearningPhaseLocal();
    }
}

// Prompt hand over screen during pass and play
function promptHandoverNextPlayer() {
    AudioSynth.playAlarm();
    const nextPlayer = gameState.players[gameState.activeDescIndex];
    
    // Create popup block or reuse Reveal Prompt overlay
    document.getElementById("role-reveal-screen").classList.add("active");
    document.getElementById("game-screen").classList.remove("active");
    
    document.getElementById("local-pass-device-prompt").classList.remove("hidden");
    document.getElementById("role-scanner-box").classList.add("hidden");
    document.getElementById("role-reveal-card").classList.add("hidden");

    document.getElementById("pass-player-name").innerText = nextPlayer.name;
    document.getElementById("btn-local-reveal-secret").onclick = () => {
        // Return back to game screen
        document.getElementById("role-reveal-screen").classList.remove("active");
        document.getElementById("game-screen").classList.add("active");
        startLocalPlayerTurn();
    };
}

// --- LOCAL DEBATE ---
function endLearningPhaseLocal() {
    gameState.phase = "DEBATE";
    document.getElementById("dash-phase-val").innerText = "ช่วงเวลาอภิปรายสืบหาตัว";
    document.getElementById("dash-phase-val").className = "dash-val font-accent text-pulse neon-text-amber";
    
    AudioSynth.playAlarm();

    // Show debate panel
    document.getElementById("quiz-container").classList.remove("active");
    document.getElementById("local-desc-entry-panel").classList.remove("active");
    document.getElementById("voting-container").classList.add("active");

    const resultsBox = document.getElementById("round-results-summary");
    const descBoard = document.getElementById("local-descriptions-board");
    const descList = document.getElementById("local-desc-list");

    if (gameState.gameMode === "spy") {
        // SPY word display descriptions board
        resultsBox.innerHTML = `
            <p class="neon-text-green">💡 บันทึกคำอธิบายจากเพื่อนทุกคนสำเร็จแล้ว!</p>
            <p>กรุณาตรวจสอบประโยคความหมายอ้อมด้านล่าง ค้นหาคนที่มีคำต่าง (สปาย) แล้วทำการถกเถียง</p>
        `;
        descBoard.classList.remove("hidden");
        descList.innerHTML = "";

        gameState.players.forEach(p => {
            if (p.status !== "alive") return;

            const card = document.createElement("div");
            card.className = "local-desc-card";

            const meta = document.createElement("div");
            meta.className = "desc-player-meta";
            meta.innerText = `${p.avatar} ${p.name}:`;

            const text = document.createElement("div");
            text.className = "desc-text";
            text.innerText = gameState.localCluesLog[p.id] || "(ไม่มีคำใบ้)";

            card.appendChild(meta);
            card.appendChild(text);
            descList.appendChild(card);
        });

    } else {
        // TRIVIA mode scoreboard display
        descBoard.classList.add("hidden");
        const qData = SCENARIOS[gameState.subjectKey].questions[gameState.currentQuestionIndex];
        
        let correct = 0;
        let wrong = 0;
        
        gameState.players.forEach(p => {
            if (p.status !== "alive") return;
            const ans = gameState.answersLog[p.id];
            if (ans === qData.correctAnswer) {
                correct++;
                gameState.teamScore += 15;
            } else {
                wrong++;
                gameState.teamScore = Math.max(0, gameState.teamScore - 8);
            }
        });

        resultsBox.innerHTML = `
            <p class="neon-text-amber">🔎 ข้อมูลการประเมินรอบคีย์ส่งข้อมูล:</p>
            <p>คำตอบที่ถูกต้องของรอบนี้คือ: ข้อ ${qData.correctAnswer}</p>
            <p>ถูกต้อง: <span class="neon-text-green">${correct} คน</span> | บิดเบือน/ผิดพลาด: <span class="neon-text-magenta">${wrong} คน</span></p>
        `;
    }

    appendSystemMessage("📢 เริ่มกุญแจห้องอภิปรายสืบหาตัวสปาย/ผู้ก่อกวน... คลิกบอร์ดควบคุมเมื่อพร้อมโหวต");

    // Local debate timer
    startTimer(50, () => {
        startLocalVotingPhase();
    });
}

// --- SINGLE PLAYER DEBATE RESOLVE (FROM EARLIER CODE) ---
function endLearningPhase() {
    clearInterval(gameState.timer);
    gameState.phase = "DEBATE";
    document.getElementById("dash-phase-val").innerText = "ช่วงเวลาอภิปรายย่อย";
    document.getElementById("dash-phase-val").className = "dash-val font-accent text-pulse neon-text-amber";
    
    AudioSynth.playAlarm();

    // Get question data — use _spyQData for spy mode, SCENARIOS for trivia
    const qData = (gameState.gameMode === "spy" && gameState._spyQData)
        ? gameState._spyQData
        : SCENARIOS[gameState.subjectKey].questions[gameState.currentQuestionIndex];
    let correctCount = 0;
    let wrongCount = 0;

    if (gameState.playerChoice === qData.correctAnswer) {
        correctCount++;
        gameState.accuracyCount++;
        gameState.teamScore += 20;
    } else {
        wrongCount++;
        gameState.teamScore = Math.max(0, gameState.teamScore - 10);
    }

    gameState.bots.forEach(bot => {
        if (bot.status !== "alive") return;
        const ans = gameState.answersLog[bot.id];
        if (ans === qData.correctAnswer) {
            correctCount++;
            gameState.teamScore += 10;
        } else {
            wrongCount++;
            gameState.teamScore = Math.max(0, gameState.teamScore - 5);
        }
    });

    const resultBox = document.getElementById("round-results-summary");
    resultBox.innerHTML = `
        <p class="neon-text-amber">🔎 ข้อมูลการประเมินรอบสะสมคำตอบ:</p>
        <p>ผลลัพธ์: <span class="neon-text-green">ถูกต้อง ${correctCount} คน</span> | <span class="neon-text-magenta">ผิดพลาด ${wrongCount} คน</span></p>
        <p>เสถียรภาพระบบความรู้อนาคต: ${gameState.teamScore} XP</p>
    `;

    appendSystemMessage(`📣 สรุปคำตอบ: ถูกต้อง ${correctCount} คน, ผิดพลาด ${wrongCount} คน เริ่มเข้าแชทอภิปรายหาตัว...`);

    simulateBotDebate(qData, wrongCount);

    startTimer(45, () => {
        startSingleplayerVotingPhase();
    });
}

// --- BOT DEBATES DIALOG (SINGLEPLAYER) ---
function simulateBotDebate(qData, wrongCount) {
    const aliveBots = gameState.bots.filter(b => b.status === "alive");
    if (aliveBots.length === 0) return;

    let delay = 1500;
    setTimeout(() => {
        const randomBot = aliveBots[Math.floor(Math.random() * aliveBots.length)];
        const msg = wrongCount > 0 
            ? `แย่ละ... มีคนเลือกคำตอบผิดตั้ง ${wrongCount} คน! สปายคอยบิดเบือนชัวร์ๆ` 
            : `ว้าว ถูกทั้งหมดเลย! หรือสปายพยายามแกล้งทำตัวตอบถูกกันแน่?`;
        appendBotMessage(randomBot, msg);
    }, delay);

    delay += 5000;

    aliveBots.forEach((bot, index) => {
        setTimeout(() => {
            let messageText = "";

            if (bot.side === "disturber") {
                if (gameState.gameMode === "spy") {
                    const itemObj = SPY_CATEGORIES[gameState.subjectKey].items[gameState.currentQuestionIndex];
                    messageText = `ข้อสอบภาพนั่นฉันดูแล้วมันสอดคล้องกับ '${itemObj.disturberWord}' แน่ๆ ฉันเลือกตัวนั้นนะ`;
                } else {
                    const distTemplates = CHAT_TEMPLATES[gameState.subjectKey].distorter;
                    messageText = distTemplates[gameState.currentQuestionIndex % distTemplates.length];
                }
            } else {
                if (gameState.gameMode === "spy") {
                    const itemObj = SPY_CATEGORIES[gameState.subjectKey].items[gameState.currentQuestionIndex];
                    messageText = `ภาพนั้นชัดเจนว่าเป็น '${itemObj.learnerWord}' โครงสร้างและรูปร่างมันตรงตามนั้น`;
                } else {
                    const templates = CHAT_TEMPLATES[gameState.subjectKey].learner;
                    messageText = templates[Math.floor(Math.random() * templates.length)];
                }
            }

            appendBotMessage(bot, messageText);
        }, delay + (index * 4000));
    });
}

// --- VOTING MODULE ---
function startSingleplayerVotingPhase() {
    gameState.phase = "VOTING";
    document.getElementById("dash-phase-val").innerText = "โหวตจับกุมสปาย";
    document.getElementById("dash-phase-val").className = "dash-val font-accent text-pulse neon-text-magenta";

    document.getElementById("quiz-container").classList.remove("active");
    document.getElementById("voting-container").classList.add("active");

    AudioSynth.playAlarm();
    renderVotingGrid();
    
    startTimer(30, () => {
        processVotes("skip");
    });
}

function startLocalVotingPhase() {
    gameState.phase = "VOTING";
    document.getElementById("dash-phase-val").innerText = "ช่วงโหวตของนักเรียน";
    document.getElementById("dash-phase-val").className = "dash-val font-accent text-pulse neon-text-magenta";

    AudioSynth.playAlarm();
    
    gameState.activeVoteIndex = 0;
    gameState.localVotedLog = {};
    startLocalPlayerVoteTurn();
}

function startLocalPlayerVoteTurn() {
    const voter = gameState.players[gameState.activeVoteIndex];
    document.getElementById("quest-label").innerText = `ตาคุณ: ${voter.name} (โหวตชี้ตัวผู้ต้องสงสัย)`;
    
    // Clear and render voting board
    renderVotingGrid();
}

function renderVotingGrid() {
    const grid = document.getElementById("players-vote-grid");
    grid.innerHTML = "";

    const activeVoter = gameState.lobbyType === "local" ? gameState.players[gameState.activeVoteIndex] : null;

    gameState.players.forEach(p => {
        const card = document.createElement("div");
        card.className = "vote-card glass-card";
        if (p.status !== "alive") card.className += " eliminated";

        const avatar = document.createElement("div");
        avatar.className = "vote-avatar";
        avatar.innerText = p.avatar;

        const details = document.createElement("div");
        details.className = "vote-details";
        
        const name = document.createElement("div");
        name.className = "vote-name";
        name.innerText = p.name;
        
        details.appendChild(name);

        // Add clue indicator text
        if (gameState.gameMode === "spy" && gameState.lobbyType === "local") {
            const clueHint = document.createElement("div");
            clueHint.className = "vote-role-hint";
            clueHint.innerText = `คำใบ้: "${gameState.localCluesLog[p.id] || "ไม่มีคำอธิบาย"}"`;
            details.appendChild(clueHint);
        } else if (p.id !== "player" && gameState.lobbyType !== "local") {
            const stateText = gameState.answersLog[p.id] === "A" ? "ส่งคำตอบข้อหลัก" : "ส่งคำตอบสปาย/อื่น";
            const clueHint = document.createElement("div");
            clueHint.className = "vote-role-hint";
            clueHint.innerText = stateText;
            details.appendChild(clueHint);
        }

        card.appendChild(avatar);
        card.appendChild(details);

        // Render vote action buttons
        const isSelf = activeVoter ? (p.id === activeVoter.id) : (p.id === "player");
        if (!isSelf && p.status === "alive") {
            const action = document.createElement("div");
            action.className = "vote-btn-action";
            
            const btn = document.createElement("button");
            btn.className = "cyber-btn small red";
            btn.innerHTML = "<span>เลือกโหวต</span>";
            
            btn.addEventListener("click", () => {
                AudioSynth.playSelect();
                if (gameState.lobbyType === "local") {
                    // Record local vote target
                    gameState.localVotedLog[activeVoter.id] = p.id;
                    nextLocalPlayerVote();
                } else {
                    processVotes(p.id);
                }
            });
            
            action.appendChild(btn);
            card.appendChild(action);
        }

        grid.appendChild(card);
    });
}

function nextLocalPlayerVote() {
    gameState.activeVoteIndex++;
    
    // Find next alive voter
    while (gameState.activeVoteIndex < gameState.players.length && gameState.players[gameState.activeVoteIndex].status !== "alive") {
        gameState.activeVoteIndex++;
    }

    if (gameState.activeVoteIndex < gameState.players.length) {
        // Show pass screen for next voter
        promptHandoverNextVoter();
    } else {
        // Resolve all local votes together
        resolveLocalVotes();
    }
}

function promptHandoverNextVoter() {
    AudioSynth.playAlarm();
    const nextPlayer = gameState.players[gameState.activeVoteIndex];
    
    document.getElementById("role-reveal-screen").classList.add("active");
    document.getElementById("game-screen").classList.remove("active");
    
    document.getElementById("local-pass-device-prompt").classList.remove("hidden");
    document.getElementById("role-scanner-box").classList.add("hidden");
    document.getElementById("role-reveal-card").classList.add("hidden");

    document.getElementById("pass-player-name").innerText = nextPlayer.name;
    document.getElementById("btn-local-reveal-secret").onclick = () => {
        document.getElementById("role-reveal-screen").classList.remove("active");
        document.getElementById("game-screen").classList.add("active");
        startLocalPlayerVoteTurn();
    };
}

function resolveLocalVotes() {
    const votesTally = {};
    gameState.players.forEach(p => {
        if (p.status === "alive") votesTally[p.id] = 0;
    });

    Object.keys(gameState.localVotedLog).forEach(voterId => {
        const targetId = gameState.localVotedLog[voterId];
        if (targetId && targetId !== "skip") {
            votesTally[targetId] = (votesTally[targetId] || 0) + 1;
        }
    });

    resolveEjected(votesTally);
}

function processVotes(playerVoteTarget) {
    clearInterval(gameState.timer);
    
    const votesTally = {};
    gameState.players.forEach(p => {
        if (p.status === "alive") votesTally[p.id] = 0;
    });

    if (playerVoteTarget && playerVoteTarget !== "skip") {
        votesTally[playerVoteTarget] = (votesTally[playerVoteTarget] || 0) + 1;
    }

    // Bots vote logic
    gameState.bots.forEach(bot => {
        if (bot.status !== "alive") return;
        
        let targetId = "skip";
        const aliveTargets = gameState.players.filter(p => p.id !== bot.id && p.status === "alive");

        if (bot.side === "learner") {
            // Find suspect who selected different answer
            const suspicious = aliveTargets.filter(p => {
                if (p.id === "player") {
                    return gameState.playerChoice !== "A";
                } else {
                    return gameState.answersLog[p.id] !== "A";
                }
            });

            if (suspicious.length > 0) {
                targetId = suspicious[Math.floor(Math.random() * suspicious.length)].id;
            } else {
                targetId = aliveTargets[Math.floor(Math.random() * aliveTargets.length)].id;
            }
        } else {
            // Disturber bots vote to frame learners
            const learners = aliveTargets.filter(p => p.side === "learner" || (p.id === "player" && gameState.playerSide === "learner"));
            if (learners.length > 0) {
                targetId = learners[Math.floor(Math.random() * learners.length)].id;
            }
        }

        if (targetId && targetId !== "skip") {
            votesTally[targetId] = (votesTally[targetId] || 0) + 1;
        }
    });

    resolveEjected(votesTally);
}

function resolveEjected(votesTally) {
    let highestVotes = 0;
    let ejectedId = null;
    let isTie = false;

    Object.keys(votesTally).forEach(id => {
        if (votesTally[id] > highestVotes) {
            highestVotes = votesTally[id];
            ejectedId = id;
            isTie = false;
        } else if (votesTally[id] === highestVotes && highestVotes > 0) {
            isTie = true;
        }
    });

    if (ejectedId && !isTie) {
        const target = gameState.players.find(p => p.id === ejectedId);
        target.status = "eliminated";
        
        const isDisturber = target.side === "disturber";
        if (isDisturber) {
            AudioSynth.playSuccess();
            gameState.teamScore += 50;
            const spyRoleLabel = gameState.gameMode === "spy" ? "สปาย" : "ผู้ก่อกวน";
            appendSystemMessage(`🎉 ผลวิจัยถูกต้อง! [${target.name}] โดนโหวตคัดออกสำเร็จ (บทบาทคือ: ${spyRoleLabel})`, true, false);
        } else {
            AudioSynth.playFail();
            gameState.teamScore = Math.max(0, gameState.teamScore - 30);
            appendSystemMessage(`😢 โหวตผิดพลาด! [${target.name}] โดนคัดออก (ความจริงคือฝ่ายเรียนรู้)`, false, true);
        }
    } else {
        AudioSynth.playSelect();
        appendSystemMessage("⚖️ คะแนนโหวตเสมอกัน! มติห้องเรียนรอบนี้จึงไม่มีใครถูกคัดออก");
    }

    checkRoundEndProgress();
}

function checkRoundEndProgress() {
    const aliveDisturbers = gameState.players.filter(p => p.side === "disturber" && p.status === "alive");
    const aliveLearners = gameState.players.filter(p => p.side === "learner" && p.status === "alive");

    if (aliveDisturbers.length === 0) {
        endGameSession("learner_victory");
        return;
    }

    if (aliveDisturbers.length >= aliveLearners.length) {
        endGameSession("disturber_victory");
        return;
    }

    // Next round checks
    gameState.currentQuestionIndex++;
    gameState.roundNumber++;

    const maxRounds = gameState.gameMode === "spy" 
        ? SPY_CATEGORIES[gameState.subjectKey].items.length 
        : SCENARIOS[gameState.subjectKey].questions.length;

    if (gameState.currentQuestionIndex >= maxRounds) {
        if (gameState.teamScore >= 160) {
            endGameSession("learner_victory");
        } else {
            endGameSession("disturber_victory");
        }
    } else {
        appendSystemMessage("🤖 กำลังจัดส่งภาพปริศนา/โจทย์ข้อใหม่ในอีก 4 วินาที...");
        setTimeout(() => {
            loadRoundSession();
        }, 4000);
    }
}

// --- TIMER CONTROL ---
function startTimer(seconds, callback) {
    if (gameState.timer) clearInterval(gameState.timer);
    gameState.timeLeft = seconds;
    gameState._timerMax = seconds; // Store max for progress bar %
    updateTimerUI();

    gameState.timer = setInterval(() => {
        gameState.timeLeft--;
        updateTimerUI();

        if (gameState.timeLeft <= 5) {
            AudioSynth.playBeep();
        }

        if (gameState.timeLeft <= 0) {
            clearInterval(gameState.timer);
            callback();
        }
    }, 1000);
}

function updateTimerUI() {
    const mins = Math.floor(gameState.timeLeft / 60).toString().padStart(2, '0');
    const secs = (gameState.timeLeft % 60).toString().padStart(2, '0');
    const timerVal = document.getElementById("dash-timer-val");
    const bar = document.getElementById("timer-progress-bar");

    if (timerVal) {
        timerVal.innerText = `${mins}:${secs}`;
        
        if (gameState.timeLeft <= 8) {
            timerVal.className = "timer-text neon-text-magenta text-pulse";
        } else if (gameState.timeLeft <= 15) {
            timerVal.className = "timer-text neon-text-amber";
        } else {
            timerVal.className = "timer-text neon-text-amber";
        }
    }

    // Update progress bar
    if (bar && gameState._timerMax) {
        const pct = Math.max(0, (gameState.timeLeft / gameState._timerMax) * 100);
        bar.style.width = `${pct}%`;
        if (pct <= 20) {
            bar.className = "timer-progress-fill danger";
        } else if (pct <= 50) {
            bar.className = "timer-progress-fill warning";
        } else {
            bar.className = "timer-progress-fill";
        }
    }
}


function usePlayerPower() {
    if (gameState.playerPowerUsed) return;
    
    const clueBox = document.getElementById("role-power-clue");
    const clueText = document.getElementById("role-power-clue-text");

    if (gameState.playerSide === 'learner') {
        AudioSynth.playSuccess();
        gameState.playerPowerUsed = true;
        document.getElementById("btn-role-power").disabled = true;

        if (gameState.gameMode === "spy") {
            const spyCat = SPY_CATEGORIES[gameState.subjectKey];
            const itemObj = spyCat.items[gameState.currentQuestionIndex];
            clueText.innerText = `เรดาร์สืบหาความจริง: คำศัพท์ของสปายสะกดไม่เหมือนของคุณ (มีตัวอักษรหรือความหมายอ้อมผิดไปเล็กน้อย)`;
        } else {
            const qData = SCENARIOS[gameState.subjectKey].questions[gameState.currentQuestionIndex];
            if (gameState.playerRole === 'detective') clueText.innerText = qData.clues.detective;
            else if (gameState.playerRole === 'biology') clueText.innerText = qData.clues.biology;
            else if (gameState.playerRole === 'math') {
                clueText.innerText = qData.clues.math;
                eliminateOneWrongOption(qData.correctAnswer);
            }
        }
        clueBox.classList.remove("hidden");
        appendChatMessage(gameState.playerName, "ฉันเรียกพลังสนับสนุนฝ่ายมาช่วยวิเคราะห์แล้ว!", "user");
    } else {
        // Disturber clue review
        AudioSynth.playAlarm();
        if (gameState.gameMode === "spy") {
            clueText.innerText = "คุณคือสปาย คำของคุณเพี้ยนเล็กน้อย จงเบี่ยงประเด็นให้เพื่อนเชื่อคำศัพท์ของคุณ!";
        } else {
            const qData = SCENARIOS[gameState.subjectKey].questions[gameState.currentQuestionIndex];
            clueText.innerText = qData.distorterClue;
        }
        clueBox.classList.remove("hidden");
    }
}

function eliminateOneWrongOption(correctKey) {
    const wrong = [];
    document.querySelectorAll(".option-btn").forEach(btn => {
        if (btn.getAttribute("data-key") !== correctKey) wrong.push(btn);
    });
    if (wrong.length > 0) {
        const target = wrong[Math.floor(Math.random() * wrong.length)];
        target.classList.add("disabled");
        target.style.opacity = "0.3";
        target.querySelector(".option-content").innerText += " (ตัดตัวเลือกให้แล้ว)";
    }
}

function useSabotageHack() {
    AudioSynth.playSabotage();
    const aliveBots = gameState.bots.filter(b => b.status === "alive");
    if (aliveBots.length === 0) return;

    const target = aliveBots[Math.floor(Math.random() * aliveBots.length)];
    gameState.hackedPlayersThisRound.push(target.id);
    document.getElementById("btn-sabotage-hack").disabled = true;
    
    document.getElementById("sabotage-status-text").innerText = `🔋 บล็อกข้อมูลของ ${target.name} สำเร็จ!`;
    appendSystemMessage(`🛡️ ระบบแจ้ง: บล็อกตัวช่วยเครือข่ายบอท ${target.name} แล้ว`);
}

function useSabotageDestroy() {
    AudioSynth.playSabotage();
    const aliveBots = gameState.bots.filter(b => b.status === "alive");
    if (aliveBots.length === 0) return;

    const target = aliveBots[Math.floor(Math.random() * aliveBots.length)];
    gameState.destroyedAnswerThisRound = target.id;
    document.getElementById("btn-sabotage-destroy").disabled = true;

    document.getElementById("sabotage-status-text").innerText = `💥 ลบข้อมูลของ ${target.name} ในเซิร์ฟเวอร์เสร็จสิ้น!`;
    appendSystemMessage(`🛡️ ระบบแจ้ง: ลบไฟล์คำวิเคราะห์ถูกต้องของบอทบางคนสูญหายในระบบคลาวด์`);
}

function botsChooseAnswers(qData) {
    gameState.answersLog = {};
    gameState.bots.forEach(bot => {
        if (bot.status !== "alive") return;
        if (gameState.hackedPlayersThisRound.includes(bot.id)) {
            bot.lastChoice = getWrongAnswerKey(qData);
        } else if (bot.side === "learner") {
            bot.lastChoice = Math.random() < 0.8 ? qData.correctAnswer : getWrongAnswerKey(qData);
        } else {
            bot.lastChoice = bot.role === "distorter" ? qData.distortedAnswer : (Math.random() < 0.45 ? qData.correctAnswer : getWrongAnswerKey(qData));
        }
        gameState.answersLog[bot.id] = bot.lastChoice;
    });
}

function getWrongAnswerKey(qData) {
    const wrong = qData.options.filter(o => o.key !== qData.correctAnswer);
    return wrong[Math.floor(Math.random() * wrong.length)].key;
}

function triggerBotSabotageChance() {
    const hacker = gameState.bots.find(b => b.role === 'hacker' && b.status === 'alive');
    if (hacker && Math.random() < 0.45) {
        gameState.playerHacked = true;
        appendSystemMessage("⚠️ [มัลแวร์โจมตี]: อุปกรณ์ติดไวรัส! ฟังก์ชัน 'บัตรผ่านความรู้' ถูกปิดกั้นชั่วคราว");
    }
}

// --- PLAYER CHAT PANEL & MODERATION ---
function handlePlayerChat() {
    const input = document.getElementById("chat-input");
    const text = input.value.trim();
    if (!text) return;

    input.value = "";
    let isClean = true;
    let cens = text;

    BLOCKED_WORDS.forEach(word => {
        const r = new RegExp(word, "gi");
        if (r.test(text)) {
            isClean = false;
            cens = cens.replace(r, "****");
        }
    });

    if (!isClean) {
        AudioSynth.playFail();
        gameState.cyberSafetyScore = Math.max(0, gameState.cyberSafetyScore - 20);
        
        const warning = document.getElementById("cyber-warning");
        warning.classList.remove("hidden");
        setTimeout(() => warning.classList.add("hidden"), 3000);

        appendSystemMessage("⚠️ [ความปลอดภัยสารสนเทศ]: ตรวจพบคำไม่สุภาพ ข้อความถูกเซ็นเซอร์และบันทึกตัดเกณฑ์คะแนน");
        appendChatMessage(gameState.playerName, cens, "user");
        return;
    }

    let col = false;
    COLLAB_KEYWORDS.forEach(k => {
        if (text.includes(k)) col = true;
    });
    if (col) gameState.participationScore = Math.min(100, gameState.participationScore + 15);

    AudioSynth.playSelect();
    appendChatMessage(gameState.playerName, text, "user");

    const alive = gameState.bots.filter(b => b.status === "alive");
    if (alive.length > 0) {
        setTimeout(() => {
            const bot = alive[Math.floor(Math.random() * alive.length)];
            let reply = `น่าวิเคราะห์ประเด็นที่ ${gameState.playerName} ทักนะ สังเกตลักษณะท่าทีกันต่อไป`;
            appendBotMessage(bot, reply);
        }, 1500);
    }
}

// --- UTILITIES FOR MESSAGES ---
function appendChatMessage(sender, text, type) {
    const container = document.getElementById("chat-messages");
    const msg = document.createElement("div");
    msg.className = `chat-msg ${type}`;
    
    const meta = document.createElement("div");
    meta.className = "chat-meta";
    
    const sendSpan = document.createElement("span");
    sendSpan.className = "chat-sender";
    sendSpan.innerText = sender;
    
    const time = document.createElement("span");
    time.className = "chat-time";
    const now = new Date();
    time.innerText = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    
    meta.appendChild(sendSpan);
    meta.appendChild(time);
    
    const txt = document.createElement("div");
    txt.className = "chat-text";
    txt.innerText = text;
    
    msg.appendChild(meta);
    msg.appendChild(txt);
    container.appendChild(msg);
    container.scrollTop = container.scrollHeight;
}

function appendBotMessage(bot, text) {
    const ind = document.getElementById("typing-indicator");
    const user = document.getElementById("typing-username");
    user.innerText = `${bot.name} กำลังกรอกข้อมูล...`;
    ind.classList.remove("hidden");
    
    setTimeout(() => {
        ind.classList.add("hidden");
        const distClass = bot.side === "disturber" ? "disturber-chat" : "";
        appendChatMessage(`${bot.avatar} ${bot.name}`, text, `bot ${distClass}`);
    }, 1400);
}

function appendSystemMessage(text, isGreen = false, isRed = false) {
    const container = document.getElementById("chat-messages");
    const msg = document.createElement("div");
    msg.className = "chat-msg system";
    if (isGreen) msg.className += " green-alert";
    if (isRed) msg.className += " red-alert";
    msg.innerText = text;
    container.appendChild(msg);
    container.scrollTop = container.scrollHeight;
}

// --- GAME OVER SUMMARY ---
function endGameSession(reason) {
    clearInterval(gameState.timer);
    showScreen("result-screen");

    const resTitle = document.getElementById("game-result-title");
    const resSub = document.getElementById("game-result-subtitle");

    // Ejected stats calculations
    const totalDisturbers = gameState.players.filter(p => p.side === "disturber").length;
    const eliminatedDisturbers = gameState.players.filter(p => p.side === "disturber" && p.status === "eliminated").length;

    let bonus = eliminatedDisturbers * 50;
    const finalTeamXP = gameState.teamScore + bonus;

    // Individual Accuracy
    const isEasy = gameState.gameMode === "spy";
    const maxRounds = isEasy 
        ? SPY_CATEGORIES[gameState.subjectKey].items.length 
        : SCENARIOS[gameState.subjectKey].questions.length;
        
    const finalAccuracy = Math.floor((gameState.accuracyCount / maxRounds) * 100);
    const safetyBonus = Math.floor((gameState.cyberSafetyScore / 100) * 50);
    
    gameState.personalScore = (gameState.accuracyCount * 40) + gameState.participationScore + safetyBonus;

    // Animate team score counter
    const teamScoreEl = document.getElementById("final-team-score");
    teamScoreEl.innerText = "0 XP";
    setTimeout(() => animateCounter(teamScoreEl, 0, finalTeamXP), 400);

    document.getElementById("final-eliminated-mafia").innerText = `${eliminatedDisturbers} / ${totalDisturbers} คน`;
    document.getElementById("final-bonus-score").innerText = `+${bonus} XP`;
    
    const progress = Math.min(100, Math.floor((finalTeamXP / 350) * 100));
    document.getElementById("final-team-progress").style.width = `${progress}%`;
    document.getElementById("final-team-progress-text").innerText = `${progress}%`;

    // Individual panel
    const playerObj = gameState.players[0]; // Player is first in local or user in single
    document.getElementById("final-player-avatar").innerText = playerObj.avatar;
    document.getElementById("final-player-name").innerText = playerObj.name;

    const roleName = isEasy 
        ? (playerObj.side === "learner" ? "นักอธิบายคำตรง" : "สปายคำศัพท์ต่าง")
        : SCENARIOS[gameState.subjectKey].roles[playerObj.role].name;
    const sideName = playerObj.side === "learner" ? "ฝ่ายเรียนรู้" : "ฝ่ายสปาย/บิดเบือน";
    document.getElementById("final-player-role").innerText = `บทบาท: ${roleName} (${sideName})`;

    document.getElementById("final-accuracy-val").innerText = `${gameState.accuracyCount} / ${maxRounds} (${finalAccuracy}%)`;
    document.getElementById("final-participation-val").innerText = `${gameState.participationScore}/100`;
    document.getElementById("final-safety-val").innerText = `สมบูรณ์ (${gameState.cyberSafetyScore}%)`;

    // Animate personal score
    const personalScoreEl = document.getElementById("final-personal-score");
    personalScoreEl.innerText = "0 XP";
    setTimeout(() => animateCounter(personalScoreEl, 0, gameState.personalScore), 800);

    // Load overall victory reason text
    let feedback = "";
    if (reason === "learner_victory") {
        AudioSynth.playSuccess();
        resTitle.innerText = "MISSION SUCCESS";
        resTitle.className = "logo-glitch neon-text-green result-win-glow";
        resSub.innerText = "ภารกิจสมบูรณ์: ฝ่ายเรียนรู้สามารถสืบหาคัดกรอง และกำจัดภัยบิดเบือนสำเร็จ!";
        feedback = "ความสามัคคีสร้างความแข็งแกร่ง! ห้องเรียนของคุณวิเคราะห์คำอธิบายความหมายอ้อม ได้ยอดเยี่ยม";
        // Launch confetti!
        setTimeout(() => Confetti.launch(150), 300);
    } else {
        AudioSynth.playFail();
        resTitle.innerText = "MISSION FAILED";
        resTitle.className = "logo-glitch neon-text-magenta result-lose-glow";
        resSub.innerText = "ภารกิจล้มเหลว: สปายบ่อนทำลายหลบหนี หรือคะแนนเสถียรภาพเสียหายเกินขีดจำกัด!";
        feedback = "สปาย/ผู้ก่อกวนซ่อนตัวได้แนบเนียนมาก พยายามตั้งใจจับตาดูความเพี้ยนในคำใบ้ครั้งต่อไปนะ";
    }
    
    document.getElementById("personal-feedback-text").innerText = feedback;

    // Render identities reveal list
    const list = document.getElementById("players-reveal-list");
    list.innerHTML = "";

    gameState.players.forEach(p => {
        const card = document.createElement("div");
        card.className = "reveal-card glass-card";
        if (p.id === playerObj.id) card.className += " user-self";

        const av = document.createElement("span");
        av.className = "reveal-avatar";
        av.innerText = p.avatar;

        const name = document.createElement("div");
        name.className = "reveal-name";
        name.innerText = p.name;

        const role = document.createElement("span");
        role.className = `reveal-role ${p.side}`;
        
        const textLabel = isEasy 
            ? (p.side === "learner" ? "คำตรง" : "สปาย") 
            : SCENARIOS[gameState.subjectKey].roles[p.role].name;
            
        role.innerText = textLabel;

        const stat = document.createElement("div");
        stat.className = `reveal-status ${p.status === "alive" ? "success" : "fail"}`;
        stat.innerText = p.status === "alive" ? "มีชีวิตรอด" : "ถูกคัดออก ❌";

        card.appendChild(av);
        card.appendChild(name);
        card.appendChild(role);
        card.appendChild(stat);
        list.appendChild(card);
    });

    // Save to scoreboard & render
    const isWin = reason === "learner_victory";
    saveScoreToBoard(gameState.playerName, finalTeamXP, gameState.subjectKey, isWin);
    renderScoreboard("scoreboard-container");
}

function resetToStart() {
    clearInterval(gameState.timer);
    if (gameState.onlinePollInterval) {
        clearInterval(gameState.onlinePollInterval);
        gameState.onlinePollInterval = null;
    }
    gameState.roomCode = null;
    gameState.isHost = false;
    gameState.chatCount = 0;

    // Reset all round/session state
    gameState.currentQuestionIndex = 0;
    gameState.roundNumber = 1;
    gameState.teamScore = 100;
    gameState.accuracyCount = 0;
    gameState.participationScore = 50;
    gameState.cyberSafetyScore = 100;
    gameState.playerPowerUsed = false;
    gameState.knowledgePassUsed = false;
    gameState.playerChoice = null;
    gameState.playerHacked = false;
    gameState.hackedPlayersThisRound = [];
    gameState.destroyedAnswerThisRound = null;
    gameState.players = [];
    gameState.bots = [];
    gameState.answersLog = {};
    gameState.localCluesLog = {};
    gameState.votesTally = {};
    gameState.localVotedLog = {};
    // Reset turn indicators
    gameState.revealIndex = 0;
    gameState.activeDescIndex = 0;
    gameState.activeVoteIndex = 0;
    gameState.phase = "LEARNING";
    
    // Clear chat
    document.getElementById("chat-messages").innerHTML = "";
    
    // Reset timer display
    const timerVal = document.getElementById("dash-timer-val");
    if (timerVal) timerVal.innerText = "00:30";
    const bar = document.getElementById("timer-progress-bar");
    if (bar) { bar.style.width = "100%"; bar.className = "timer-progress-fill"; }
    
    // Enable inputs
    document.getElementById("player-name").disabled = false;
    
    // Reset buttons
    document.getElementById("btn-role-power").disabled = false;
    document.getElementById("btn-knowledge-pass").disabled = false;
    document.getElementById("btn-sabotage-hack").disabled = false;
    document.getElementById("btn-sabotage-destroy").disabled = false;
    
    // Toggle containers
    document.getElementById("local-descriptions-board").classList.add("hidden");

    // Reset online setup UI elements
    document.getElementById("online-lobby-wait").classList.add("hidden");
    document.getElementById("host-setup-panel").classList.remove("hidden");
    document.getElementById("join-setup-panel").classList.add("hidden");
    document.getElementById("btn-toggle-host").className = "cyber-btn small gold";
    document.getElementById("btn-toggle-join").className = "cyber-btn small gray";
    document.getElementById("online-join-code").value = "";

    // Reset result screen role reveal glow
    const resTitle = document.getElementById("game-result-title");
    resTitle.className = "logo-glitch winner-text";

    showScreenWithTransition("start-screen");
}

function showScreen(screenId) {
    document.querySelectorAll(".screen").forEach(s => {
        s.classList.remove("active");
    });
    const target = document.getElementById(screenId);
    if (target) {
        target.classList.add("active");
    }
}

// --- SCREEN TRANSITION WITH LOADING OVERLAY ---
function showScreenWithTransition(screenId, delay = 600) {
    const overlay = document.getElementById("screen-transition-overlay");
    if (overlay) {
        overlay.style.display = "flex";
        setTimeout(() => {
            showScreen(screenId);
            setTimeout(() => {
                overlay.style.display = "none";
            }, 300);
        }, delay);
    } else {
        showScreen(screenId);
    }
}

// --- CONFETTI SYSTEM ---
const Confetti = {
    canvas: null,
    ctx: null,
    particles: [],
    animId: null,

    init() {
        this.canvas = document.getElementById("confetti-canvas");
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext("2d");
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    },

    createParticle() {
        return {
            x: Math.random() * (this.canvas ? this.canvas.width : 800),
            y: -20,
            size: Math.random() * 10 + 4,
            color: ["#00ffaa","#00d2ff","#ffaa00","#ff007f","#7b2ff7","#ffffff"][Math.floor(Math.random() * 6)],
            speed: Math.random() * 4 + 2,
            drift: (Math.random() - 0.5) * 2,
            rotation: Math.random() * 360,
            rotSpeed: (Math.random() - 0.5) * 6,
            shape: Math.random() < 0.5 ? "rect" : "circle",
            opacity: 1
        };
    },

    launch(count = 120) {
        if (!this.canvas) this.init();
        if (!this.canvas) return;

        this.canvas.style.display = "block";
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.particles = [];

        for (let i = 0; i < count; i++) {
            setTimeout(() => {
                this.particles.push(this.createParticle());
            }, i * 25);
        }

        if (this.animId) cancelAnimationFrame(this.animId);
        this._animate();

        setTimeout(() => this.stop(), 5000);
    },

    _animate() {
        if (!this.ctx) return;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        this.particles = this.particles.filter(p => p.opacity > 0.05);

        this.particles.forEach(p => {
            p.y += p.speed;
            p.x += p.drift;
            p.rotation += p.rotSpeed;
            if (p.y > this.canvas.height * 0.7) p.opacity -= 0.02;

            this.ctx.save();
            this.ctx.globalAlpha = p.opacity;
            this.ctx.fillStyle = p.color;
            this.ctx.translate(p.x, p.y);
            this.ctx.rotate((p.rotation * Math.PI) / 180);

            if (p.shape === "circle") {
                this.ctx.beginPath();
                this.ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
                this.ctx.fill();
            } else {
                this.ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
            }
            this.ctx.restore();
        });

        if (this.particles.length > 0) {
            this.animId = requestAnimationFrame(() => this._animate());
        } else {
            this.stop();
        }
    },

    stop() {
        if (this.animId) cancelAnimationFrame(this.animId);
        if (this.canvas) this.canvas.style.display = "none";
        if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.particles = [];
    }
};

// --- ANIMATED SCORE COUNTER ---
function animateCounter(element, from, to, duration = 1200) {
    if (!element) return;
    const start = performance.now();
    const diff = to - from;

    function step(timestamp) {
        const elapsed = timestamp - start;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
        const current = Math.floor(from + diff * eased);
        element.innerText = `${current} XP`;
        element.classList.add("score-counting");
        setTimeout(() => element.classList.remove("score-counting"), 300);
        if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

// --- SCOREBOARD (localStorage) ---
const SCOREBOARD_KEY = "edu_mafia_scoreboard";

function saveScoreToBoard(playerName, xp, subject, win) {
    let board = [];
    try {
        board = JSON.parse(localStorage.getItem(SCOREBOARD_KEY)) || [];
    } catch (e) { board = []; }

    board.push({
        name: playerName,
        xp: xp,
        subject: subject,
        win: win,
        date: new Date().toLocaleDateString("th-TH", { day: "2-digit", month: "short" })
    });

    // Sort by XP desc, keep top 10
    board.sort((a, b) => b.xp - a.xp);
    board = board.slice(0, 10);
    localStorage.setItem(SCOREBOARD_KEY, JSON.stringify(board));
    return board;
}

function renderScoreboard(containerId) {
    let board = [];
    try {
        board = JSON.parse(localStorage.getItem(SCOREBOARD_KEY)) || [];
    } catch (e) { board = []; }

    const container = document.getElementById(containerId);
    if (!container) return;

    if (board.length === 0) {
        container.innerHTML = `<div class="scoreboard-panel"><h3>🏆 ผลสะสมทุกเซสชัน (Top 10)</h3><p style="color:var(--text-muted);font-size:0.85rem;">ยังไม่มีประวัติการเล่น</p></div>`;
        return;
    }

    const rankSymbols = ["🥇", "🥈", "🥉"];
    const rankClasses = ["gold", "silver", "bronze"];

    let html = `<div class="scoreboard-panel">
        <h3>🏆 ผลสะสมทุกเซสชัน (Top 10)</h3>
        <div class="scoreboard-list">`;

    board.forEach((entry, i) => {
        const rank = i < 3 ? rankSymbols[i] : `#${i + 1}`;
        const rankClass = i < 3 ? rankClasses[i] : "";
        html += `
        <div class="scoreboard-item">
            <span class="scoreboard-rank ${rankClass}">${rank}</span>
            <span class="scoreboard-name">${entry.name} ${entry.win ? "✅" : "❌"}</span>
            <span class="scoreboard-xp">${entry.xp} XP</span>
            <span class="scoreboard-date">${entry.date}</span>
        </div>`;
    });

    html += `</div>
        <button class="btn-clear-history" onclick="clearScoreboard('${containerId}')">🗑️ ล้างประวัติ</button>
    </div>`;

    container.innerHTML = html;
}

function clearScoreboard(containerId) {
    localStorage.removeItem(SCOREBOARD_KEY);
    renderScoreboard(containerId);
}

// --- CHAT DEBOUNCE (prevent double submit) ---
let _chatLastSubmit = 0;
const _chatDebounceMs = 500;

const _origHandlePlayerChat = handlePlayerChat;
function handlePlayerChat() {
    const now = Date.now();
    if (now - _chatLastSubmit < _chatDebounceMs) return;
    _chatLastSubmit = now;
    _origHandlePlayerChat();
}

const _origHandlePlayerChatOnline = handlePlayerChatOnline;
function handlePlayerChatOnline() {
    const now = Date.now();
    if (now - _chatLastSubmit < _chatDebounceMs) return;
    _chatLastSubmit = now;
    _origHandlePlayerChatOnline();
}

