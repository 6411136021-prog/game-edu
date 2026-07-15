<?php
/**
 * Edu-Mafia: Mock Network Players Simulator (PHP version)
 * Usage: C:\xampp\php\php.exe mock_players.php <ROOM_CODE>
 */

if (php_sapi_name() !== 'cli') {
    die("This script must be run via the CLI (command line).");
}

$roomCode = isset($argv[1]) ? strtoupper(trim($argv[1])) : '';
if (empty($roomCode)) {
    die("Error: Please supply a Room Code: php mock_players.php ROOM-123\n");
}

$apiBase = 'http://127.0.0.1:8088/api.php';

$players = [
    [ 'id' => 'p_choojai', 'name' => 'ชูใจ', 'avatar' => '👩‍💻', 'clue' => 'ใช้ร่างภาพวาดและลบออกได้มีสีดำ' ],
    [ 'id' => 'p_piti', 'name' => 'ปิติ', 'avatar' => '🕵️', 'clue' => 'เป็นแท่งยาวไส้ทำด้วยคาร์บอน' ]
];

function apiCall($url, $action, $roomCode, $params = []) {
    $paramsString = http_build_query(array_merge([
        'action' => $action,
        'roomCode' => $roomCode
    ], $params));
    
    $fullUrl = "$url?$paramsString";
    
    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $fullUrl);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    $response = curl_exec($ch);
    curl_close($ch);
    
    return json_decode($response, true);
}

echo "📡 Simulating mock players for room: $roomCode\n";

// 1. Join Lobby
foreach ($players as $p) {
    echo "👤 Joining {$p['name']}...\n";
    $res = apiCall($apiBase, 'join', $roomCode, [
        'playerId' => $p['id'],
        'playerName' => $p['name'],
        'playerAvatar' => $p['avatar']
    ]);
    if (!$res || !$res['success']) {
        die("Join failed for {$p['name']}: " . ($res ? $res['error'] : 'Unknown error') . "\n");
    }
}

echo "✅ Mock players joined. Waiting in lobby...\n";

$statesSeen = [];

while (true) {
    usleep(1500000); // 1.5 seconds sleep
    
    $data = apiCall($apiBase, 'poll', $roomCode);
    if (!$data || !$data['success']) {
        echo "Poll error: " . ($data ? $data['error'] : 'cURL timeout') . "\n";
        continue;
    }
    
    $room = $data['room'];
    $status = $room['status'];
    
    if ($status === 'lobby') {
        $names = array_map(function($p) { return $p['name']; }, $room['players']);
        echo "Lobby active. Connected players: " . implode(', ', $names) . "\n";
    } 
    elseif ($status === 'revealing') {
        if (!isset($statesSeen['revealing'])) {
            echo "👀 Revealing roles! Submitting read reveals...\n";
            foreach ($players as $p) {
                apiCall($apiBase, 'submit_reveal', $roomCode, [ 'playerId' => $p['id'] ]);
            }
            $statesSeen['revealing'] = true;
        }
    } 
    elseif ($status === 'learning') {
        $qIdx = $room['currentQuestionIndex'];
        if (!isset($statesSeen["learning_$qIdx"])) {
            echo "✏️ Learning Round {$room['roundNumber']}! Submitting clues...\n";
            foreach ($players as $p) {
                $val = $room['gameMode'] === 'spy' ? $p['clue'] : 'A';
                apiCall($apiBase, 'submit_action', $roomCode, [ 'playerId' => $p['id'], 'value' => $val ]);
            }
            $statesSeen["learning_$qIdx"] = true;
        }
    } 
    elseif ($status === 'debate') {
        // Debate phase: wait for host action
    } 
    elseif ($status === 'voting') {
        $qIdx = $room['currentQuestionIndex'];
        if (!isset($statesSeen["voting_$qIdx"])) {
            echo "🗳️ Voting phase! Mock players voting...\n";
            foreach ($players as $p) {
                apiCall($apiBase, 'submit_vote', $roomCode, [ 'playerId' => $p['id'], 'targetId' => 'skip' ]);
            }
            $statesSeen["voting_$qIdx"] = true;
        }
    } 
    elseif ($status === 'gameover') {
        echo "🏆 Game Over! Reason: {$room['reason']}\n";
        echo "Cleaning up mock players...\n";
        exit(0);
    }
}
