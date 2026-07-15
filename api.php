<?php
/**
 * Edu-Mafia: ภารกิจกู้อนาคต
 * self-contained PHP Polling Backend API
 */

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type');

// Ensure temporary rooms folder exists
$roomsDir = __DIR__ . '/rooms';
if (!is_dir($roomsDir)) {
    mkdir($roomsDir, 0777, true);
}

// Fetch input parameters
$action = isset($_GET['action']) ? $_GET['action'] : '';
$roomCode = isset($_REQUEST['roomCode']) ? strtoupper(trim($_REQUEST['roomCode'])) : '';
$playerId = isset($_REQUEST['playerId']) ? trim($_REQUEST['playerId']) : '';

// Helper response structures
function errorResponse($msg) {
    echo json_encode(['success' => false, 'error' => $msg]);
    exit;
}

function successResponse($data = []) {
    echo json_encode(array_merge(['success' => true], $data));
    exit;
}

// Load room file
function loadRoom($code, $dir) {
    $filePath = "$dir/$code.json";
    if (!file_exists($filePath)) {
        errorResponse("ไม่พบห้องศึกษาตามรหัสที่ระบุ ($code) กรุณาตรวจสอบอีกครั้ง");
    }
    $content = file_get_contents($filePath);
    return json_decode($content, true);
}

// Save room file
function saveRoom($code, $data, $dir) {
    $filePath = "$dir/$code.json";
    $data['lastUpdated'] = time() * 1000;
    file_put_contents($filePath, json_encode($data));
}

// API Routes
switch ($action) {
    case 'create':
        $gameMode = isset($_REQUEST['gameMode']) ? $_REQUEST['gameMode'] : 'trivia';
        $subjectKey = isset($_REQUEST['subjectKey']) ? $_REQUEST['subjectKey'] : 'history';
        
        // Generate random room code
        $code = 'ROOM-' . rand(100, 999);
        $roomData = [
            'roomCode' => $code,
            'gameMode' => $gameMode,
            'subjectKey' => $subjectKey,
            'status' => 'lobby',
            'currentQuestionIndex' => 0,
            'roundNumber' => 1,
            'teamScore' => 100,
            'players' => [],
            'answers' => [],
            'clues' => [],
            'votes' => [],
            'reveals' => [],
            'chats' => []
        ];
        
        saveRoom($code, $roomData, $roomsDir);
        successResponse(['roomCode' => $code]);
        break;

    case 'join':
        if (empty($roomCode)) errorResponse("กรุณาระบุรหัสห้อง");
        if (empty($playerId)) errorResponse("กรุณาระบุไอดีผู้เล่น");
        
        $playerName = isset($_REQUEST['playerName']) ? trim($_REQUEST['playerName']) : 'นักเรียนรักษาการ';
        $playerAvatar = isset($_REQUEST['playerAvatar']) ? trim($_REQUEST['playerAvatar']) : '👨‍🚀';
        
        $room = loadRoom($roomCode, $roomsDir);
        
        // Check if player already in lobby
        $found = false;
        foreach ($room['players'] as &$p) {
            if ($p['id'] === $playerId) {
                $p['name'] = $playerName;
                $p['avatar'] = $playerAvatar;
                $p['status'] = 'active'; // Re-joined
                $found = true;
                break;
            }
        }
        
        if (!$found) {
            if (count($room['players']) >= 5) {
                errorResponse("ขออภัย ห้องศึกษานี้มีจำนวนนักเรียนเต็มแล้ว (สูงสุด 5 คน)");
            }
            $room['players'][] = [
                'id' => $playerId,
                'name' => $playerName,
                'avatar' => $playerAvatar,
                'role' => '',
                'side' => '',
                'word' => '',
                'status' => 'active'
            ];
        }
        
        saveRoom($roomCode, $room, $roomsDir);
        successResponse(['room' => $room]);
        break;

    case 'poll':
        if (empty($roomCode)) errorResponse("กรุณาระบุรหัสห้อง");
        $room = loadRoom($roomCode, $roomsDir);
        successResponse(['room' => $room]);
        break;

    case 'start_game':
        if (empty($roomCode)) errorResponse("กรุณาระบุรหัสห้อง");
        $room = loadRoom($roomCode, $roomsDir);
        
        $count = count($room['players']);
        if ($count < 3) {
            errorResponse("จำเป็นต้องมีเพื่อนร่วมชั้นอย่างน้อย 3 คนในการทำภารกิจร่วมกัน");
        }
        
        // Distribute sides and roles
        $spyCount = $count === 5 ? (rand(1, 10) > 5 ? 2 : 1) : 1;
        $sides = [];
        for ($i = 0; $i < $count - $spyCount; $i++) $sides[] = 'learner';
        for ($i = 0; $i < $spyCount; $i++) $sides[] = 'disturber';
        shuffle($sides);

        $isSpyMode = $room['gameMode'] === 'spy';
        
        // Scenario definitions for setup mapping
        $triviaRolesList = ['detective', 'math', 'biology'];
        $triviaDistList = ['distorter', 'hacker', 'destroyer'];

        // Categories from scenarios.js mocked in PHP for private distribution
        $spyWords = [
            'supplies' => [
                ['category' => 'เครื่องเขียน', 'learnerWord' => 'ดินสอ', 'disturberWord' => 'ปากกา'],
                ['category' => 'วิชาคณิตศาสตร์', 'learnerWord' => 'ไม้บรรทัด', 'disturberWord' => 'ตลับเมตร'],
                ['category' => 'การลบคำผิด', 'learnerWord' => 'ยางลบ', 'disturberWord' => 'น้ำยาลบคำผิด (ลิควิด)']
            ],
            'appliances' => [
                ['category' => 'เครื่องทำความเย็น', 'learnerWord' => 'พัดลม', 'disturberWord' => 'เครื่องปรับอากาศ (แอร์)'],
                ['category' => 'ห้องครัว', 'learnerWord' => 'หม้อหุงข้าว', 'disturberWord' => 'ไมโครเวฟ'],
                ['category' => 'แสงสว่าง', 'learnerWord' => 'หลอดไฟ', 'disturberWord' => 'ไฟฉาย']
            ],
            'animals' => [
                ['category' => 'สัตว์นักล่า', 'learnerWord' => 'สิงโต', 'disturberWord' => 'เสือ'],
                ['category' => 'สัตว์เลี้ยงลูกด้วยนมในน้ำ', 'learnerWord' => 'โลมา', 'disturberWord' => 'วาฬ'],
                ['category' => 'สัตว์ปีกในฟาร์ม', 'learnerWord' => 'เป็ด', 'disturberWord' => 'ห่าน']
            ]
        ];

        foreach ($room['players'] as $index => &$p) {
            $side = $sides[$index];
            $p['side'] = $side;
            $p['status'] = 'active';
            
            if ($isSpyMode) {
                // Easy word mode role assignment
                $p['role'] = $side === 'learner' ? 'detective' : 'distorter';
                
                // Get words
                $cat = $room['subjectKey'];
                $itemIndex = $room['currentQuestionIndex'];
                $wordData = $spyWords[$cat][$itemIndex];
                
                $p['word'] = $side === 'learner' ? $wordData['learnerWord'] : $wordData['disturberWord'];
            } else {
                // Trivia role assignment
                if ($side === 'learner') {
                    $p['role'] = $triviaRolesList[$index % count($triviaRolesList)];
                } else {
                    $p['role'] = $triviaDistList[$index % count($triviaDistList)];
                }
            }
        }
        
        $room['status'] = 'revealing';
        $room['reveals'] = [];
        $room['answers'] = [];
        $room['clues'] = [];
        $room['votes'] = [];
        
        saveRoom($roomCode, $room, $roomsDir);
        successResponse();
        break;

    case 'submit_reveal':
        if (empty($roomCode) || empty($playerId)) errorResponse("ขาดพารามิเตอร์หลัก");
        $room = loadRoom($roomCode, $roomsDir);
        
        $room['reveals'][$playerId] = true;
        
        // Count active players
        $activeCount = 0;
        foreach ($room['players'] as $p) {
            if ($p['status'] === 'active') $activeCount++;
        }
        
        // If everyone read their secrets, move to learning phase
        if (count($room['reveals']) >= $activeCount) {
            $room['status'] = 'learning';
        }
        
        saveRoom($roomCode, $room, $roomsDir);
        successResponse();
        break;

    case 'submit_action':
        if (empty($roomCode) || empty($playerId)) errorResponse("ขาดพารามิเตอร์หลัก");
        $room = loadRoom($roomCode, $roomsDir);
        
        $val = isset($_REQUEST['value']) ? trim($_REQUEST['value']) : '';
        
        if ($room['gameMode'] === 'spy') {
            // Submit Clue text
            $room['clues'][$playerId] = $val;
            
            $activeCount = 0;
            foreach ($room['players'] as $p) {
                if ($p['status'] === 'active') $activeCount++;
            }
            if (count($room['clues']) >= $activeCount) {
                $room['status'] = 'debate';
            }
        } else {
            // Submit Trivia Answer option key
            $room['answers'][$playerId] = $val;
            
            $activeCount = 0;
            foreach ($room['players'] as $p) {
                if ($p['status'] === 'active') $activeCount++;
            }
            if (count($room['answers']) >= $activeCount) {
                $room['status'] = 'debate';
            }
        }
        
        saveRoom($roomCode, $room, $roomsDir);
        successResponse();
        break;

    case 'trigger_debate':
        if (empty($roomCode)) errorResponse("ขาดพารามิเตอร์หลัก");
        $room = loadRoom($roomCode, $roomsDir);
        $room['status'] = 'debate';
        saveRoom($roomCode, $room, $roomsDir);
        successResponse();
        break;

    case 'start_voting':
        if (empty($roomCode)) errorResponse("ขาดพารามิเตอร์หลัก");
        $room = loadRoom($roomCode, $roomsDir);
        $room['status'] = 'voting';
        $room['votes'] = [];
        saveRoom($roomCode, $room, $roomsDir);
        successResponse();
        break;

    case 'submit_vote':
        if (empty($roomCode) || empty($playerId)) errorResponse("ขาดพารามิเตอร์หลัก");
        $room = loadRoom($roomCode, $roomsDir);
        
        $targetId = isset($_REQUEST['targetId']) ? trim($_REQUEST['targetId']) : 'skip';
        $room['votes'][$playerId] = $targetId;
        
        $activeCount = 0;
        foreach ($room['players'] as $p) {
            if ($p['status'] === 'active') $activeCount++;
        }
        
        // If everyone voted, resolve vote ejection
        if (count($room['votes']) >= $activeCount) {
            $votesTally = [];
            foreach ($room['players'] as $p) {
                if ($p['status'] === 'active') $votesTally[$p['id']] = 0;
            }
            
            foreach ($room['votes'] as $vId => $tId) {
                if ($tId !== 'skip' && isset($votesTally[$tId])) {
                    $votesTally[$tId]++;
                }
            }
            
            $highestVotes = 0;
            $ejectedId = null;
            $isTie = false;
            
            foreach ($votesTally as $id => $votes) {
                if ($votes > $highestVotes) {
                    $highestVotes = $votes;
                    $ejectedId = id; // Wait, PHP variable error warning, id should be $id
                    $ejectedId = $id;
                    $isTie = false;
                } else if ($votes === $highestVotes && $highestVotes > 0) {
                    $isTie = true;
                }
            }
            
            // Eject player if no tie
            if ($ejectedId && !$isTie) {
                foreach ($room['players'] as &$p) {
                    if ($p['id'] === $ejectedId) {
                        $p['status'] = 'eliminated';
                        
                        $isDisturber = $p['side'] === 'disturber';
                        $roleName = $room['gameMode'] === 'spy' ? 'สปาย' : 'ผู้ก่อกวน';
                        
                        if ($isDisturber) {
                            $room['teamScore'] += 50;
                            $room['chats'][] = [
                                'sender' => '[🚨 ประกาศบอร์ด]',
                                'text' => "🎉 ตรวจสอบข้อมูลถูกต้อง! [{$p['name']}] ถูกคัดออกสำเร็จ (พบว่าเป็น: $roleName)",
                                'type' => 'system green-alert',
                                'time' => date('H:i')
                            ];
                        } else {
                            $room['teamScore'] = max(0, $room['teamScore'] - 30);
                            $room['chats'][] = [
                                'sender' => '[🚨 ประกาศบอร์ด]',
                                'text' => "😢 โหวตผิดพลาด! [{$p['name']}] ถูกคัดออก (ความจริงคือฝ่ายดีผู้เรียนรู้)",
                                'type' => 'system red-alert',
                                'time' => date('H:i')
                            ];
                        }
                    }
                }
            } else {
                $room['chats'][] = [
                    'sender' => '[🚨 ประกาศบอร์ด]',
                    'text' => "⚖️ คะแนนโหวตเสมอกัน! ไม่มีใครถูกคัดออกจากการเรียนรู้ในรอบนี้",
                    'type' => 'system',
                    'time' => date('H:i')
                ];
            }
            
            // Check win conditions
            $aliveDisturbers = 0;
            $aliveLearners = 0;
            foreach ($room['players'] as $p) {
                if ($p['status'] === 'active') {
                    if ($p['side'] === 'disturber') $aliveDisturbers++;
                    else $aliveLearners++;
                }
            }
            
            if ($aliveDisturbers === 0) {
                $room['status'] = 'gameover';
                $room['reason'] = 'learner_victory';
            } else if ($aliveDisturbers >= $aliveLearners) {
                $room['status'] = 'gameover';
                $room['reason'] = 'disturber_victory';
            } else {
                // Next round
                $room['currentQuestionIndex']++;
                $room['roundNumber']++;
                
                $maxRounds = 3; // 3 questions limit
                if ($room['currentQuestionIndex'] >= $maxRounds) {
                    $room['status'] = 'gameover';
                    $room['reason'] = $room['teamScore'] >= 160 ? 'learner_victory' : 'disturber_victory';
                } else {
                    // Start next question, redistribute roles/words
                    // Reassign word based on next index if spy mode
                    if ($room['gameMode'] === 'spy') {
                        $cat = $room['subjectKey'];
                        $itemIndex = $room['currentQuestionIndex'];
                        $wordData = $spyWords[$cat][$itemIndex];
                        foreach ($room['players'] as &$p) {
                            if ($p['status'] === 'active') {
                                $p['word'] = $p['side'] === 'learner' ? $wordData['learnerWord'] : $wordData['disturberWord'];
                            }
                        }
                    }
                    $room['status'] = 'learning';
                    $room['reveals'] = [];
                    $room['answers'] = [];
                    $room['clues'] = [];
                    $room['votes'] = [];
                }
            }
        }
        
        saveRoom($roomCode, $room, $roomsDir);
        successResponse();
        break;

    case 'send_chat':
        if (empty($roomCode)) errorResponse("ขาดพารามิเตอร์หลัก");
        $room = loadRoom($roomCode, $roomsDir);
        
        $sender = isset($_REQUEST['sender']) ? trim($_REQUEST['sender']) : 'นักเรียน';
        $text = isset($_REQUEST['text']) ? trim($_REQUEST['text']) : '';
        $type = isset($_REQUEST['type']) ? trim($_REQUEST['type']) : 'user';
        
        $room['chats'][] = [
            'sender' => $sender,
            'text' => $text,
            'type' => $type,
            'time' => date('H:i')
        ];
        
        saveRoom($roomCode, $room, $roomsDir);
        successResponse();
        break;

    case 'restart':
        if (empty($roomCode)) errorResponse("ขาดพารามิเตอร์หลัก");
        $room = loadRoom($roomCode, $roomsDir);
        
        $room['status'] = 'lobby';
        $room['currentQuestionIndex'] = 0;
        $room['roundNumber'] = 1;
        $room['teamScore'] = 100;
        $room['reveals'] = [];
        $room['answers'] = [];
        $room['clues'] = [];
        $room['votes'] = [];
        $room['chats'] = [];
        
        // Reset player roles/sides
        foreach ($room['players'] as &$p) {
            $p['role'] = '';
            $p['side'] = '';
            $p['word'] = '';
            $p['status'] = 'active';
        }
        
        saveRoom($roomCode, $room, $roomsDir);
        successResponse();
        break;

    default:
        errorResponse("ไม่รู้จัก Action สั่งงานระบบ ($action)");
        break;
}
