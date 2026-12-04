import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Mail,
  AlertTriangle,
  Sparkles,
  Users,
  Award,
  LogOut,
  CheckCircle2,
  X,
  Lock,
  Download,
  Printer,
  Gift,
  Box,
  Upload,
  ExternalLink
} from 'lucide-react';
import AppleTreeMap from './AppleTreeMap.jsx';
import AppleTreeMap3D from './AppleTreeMap3D.jsx';
import {
  CHARACTER_AVATARS,
  EMOTION_TEMPLATES,
  getStudentBadges,
  getTreeStage,
  MAP_THEMES,
  MAX_TREE_LEVEL,
  QUICK_EMOTES,
  TREE_TIERS
} from '../../shared/gameConfig.js';
import { checkProfanity } from '../../shared/profanityFilter.js';
import { checkDuplicateMessage } from '../../shared/duplicateRule.js';
import { downloadStudentCardPng, openPrintableReport } from '../utils/cardExporter.js';
import { apiUrl, getSocketPath } from '../utils/apiBase.js';

export default function StudentWorld({ session, onExit }) {
  const { code, studentNumber } = session;
  const [avatar, setAvatar] = useState(session.avatar || 'apple');
  const [view, setView] = useState(session.initialView);
  const [players, setPlayers] = useState([]);
  const [effects, setEffects] = useState([]);
  const [toast, setToast] = useState(null);

  // 모달 상태
  const [activeModal, setActiveModal] = useState(null); // 'compose' | 'inbox' | 'tree' | 'badges' | 'friends' | null
  const [composeType, setComposeType] = useState('thanks');
  const [composeTo, setComposeTo] = useState(studentNumber === 1 ? 2 : 1);
  const [composeTag, setComposeTag] = useState(EMOTION_TEMPLATES.thanks.tags[0]);
  const [composeText, setComposeText] = useState('');
  const [composePublic, setComposePublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // 편지함 탭 & 답장 & 우측 실시간 대시보드 탭
  const [mailTab, setMailTab] = useState('inbox');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [sidebarTab, setSidebarTab] = useState('sent'); // 'sent' | 'unsent' | 'replies'

  // 비속어 경고 팝업 & 선생님 선물 팝업 & 3D 뷰 / Tripo3D GLB 커스텀 모델
  const [warningPopup, setWarningPopup] = useState(null);
  const [giftPopup, setGiftPopup] = useState(null);
  const [viewMode, setViewMode] = useState('3d'); // '3d' | '2d'
  const [customCharGlbUrl, setCustomCharGlbUrl] = useState(null);
  const [customTreeGlbUrl, setCustomTreeGlbUrl] = useState(null);

  const socketRef = useRef(null);
  const socketConnectedRef = useRef(false);
  const latestPosRef = useRef({ x: 700, y: 605, facing: 'down', walking: false });
  const lastMoveTimeRef = useRef(Date.now());
  const viewVersionRef = useRef(session.initialView?.version || 1);
  const avatarRef = useRef(avatar);
  const lastGiftIdRef = useRef(session.initialView?.teacherGifts?.[0]?.id || null);

  avatarRef.current = avatar;
  if (view?.version) viewVersionRef.current = view.version;

  const showToast = (text, kind = 'success') => {
    setToast({ text, kind, id: Date.now() });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshView = async () => {
    try {
      const res = await fetch(apiUrl(`/api/student/${code}/${studentNumber}`));
      if (res.ok) {
        const data = await res.json();
        setView(data);
      }
    } catch {
      // ignore transient error
    }
  };

  // Socket.IO 연결 + Vercel Serverless 환경 자동 HTTP 동기화 폴백
  useEffect(() => {
    const socket = io({
      path: getSocketPath(),
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 2,
      timeout: 3000
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socketConnectedRef.current = true;
      socket.emit('student:join-map', { code, studentNumber, avatar: avatarRef.current });
    });

    socket.on('disconnect', () => {
      socketConnectedRef.current = false;
    });

    socket.on('connect_error', () => {
      socketConnectedRef.current = false;
    });

    socket.on('players:update', (list) => {
      setPlayers(list);
    });

    socket.on('player:moved', (moved) => {
      setPlayers((prev) =>
        prev.map((p) =>
          p.studentNumber === moved.studentNumber
            ? { ...p, x: moved.x, y: moved.y, facing: moved.facing, walking: moved.walking }
            : p
        )
      );
    });

    // 100ms 틱 배칭 델타 이동 패킷 수신 (2,000명 동시 접속 최적화)
    socket.on('players:delta', (batch) => {
      if (!Array.isArray(batch) || batch.length === 0) return;
      const byNum = new Map(batch.map((b) => [Number(b.studentNumber), b]));
      setPlayers((prev) =>
        prev.map((p) => {
          const d = byNum.get(Number(p.studentNumber));
          return d ? { ...p, x: d.x, y: d.y, facing: d.facing, walking: d.walking } : p;
        })
      );
    });

    socket.on('player:emote', ({ studentNumber: num, emote, expiresAt }) => {
      setPlayers((prev) =>
        prev.map((p) => (p.studentNumber === num ? { ...p, emote, emoteExpiresAt: expiresAt } : p))
      );
    });

    socket.on('map:effect', (eff) => {
      setEffects((prev) => [...prev.slice(-10), { ...eff, ts: Date.now() }]);
      if (eff.levelUp) {
        showToast(`🎉 우리 반 사과나무가 Lv.${eff.levelUp.level} ${eff.levelUp.name}(으)로 자랐어요!`, 'celebrate');
      }
    });

    socket.on('messages:refresh', (info) => {
      refreshView();
      if (info?.targetNumber === studentNumber) {
        if (info.type === 'reconcile') {
          showToast(`🤝 ${info.fromNumber}번 친구가 화해 답장을 보냈어요! 사과·행복 포인트 적립!`, 'celebrate');
        } else {
          showToast(`💌 ${info.fromNumber}번 친구에게서 따뜻한 마음이 도착했어요!`, 'info');
        }
      }
    });

    socket.on('class:state-changed', (patch) => {
      setView((prev) => (prev ? { ...prev, ...patch } : prev));
    });

    socket.on('student:moderation', ({ studentNumber: target, muted, warningReset }) => {
      if (Number(target) === Number(studentNumber)) {
        refreshView();
        if (muted) {
          showToast('⚠️ 선생님이 채팅 및 메시지 전송을 잠시 제한했어요.', 'warn');
        } else if (warningReset) {
          showToast('✨ 선생님이 경고 기록을 초기화해 주셨어요. 고운 말을 함께 지켜요!', 'success');
        } else {
          showToast('✅ 채팅 제한이 해제되었어요!', 'success');
        }
      }
    });

    socket.on('teacher:gift', (gift) => {
      if (gift && (gift.targetNumber === 'all' || Number(gift.targetNumber) === Number(studentNumber))) {
        lastGiftIdRef.current = gift.id;
        setGiftPopup(gift);
        refreshView();
      }
    });

    // Serverless(Vercel) 안정형 Heartbeat + 백그라운드 Keepalive (로그아웃↔로그인 깜빡임 원천 제거!)
    let cancelled = false;
    let pollTimer = null;
    let errorBackoff = 0;

    const scheduleNextHeartbeat = (immediate = false) => {
      if (cancelled) return;
      if (pollTimer) clearTimeout(pollTimer);
      const isHidden = document.hidden;
      const isIdle = Date.now() - lastMoveTimeRef.current > 8000;
      // 탭이 백그라운드여도 15초마다 Keepalive 전송 (서버 TTL 45초이므로 절대 끊기지 않음!)
      const baseMs = immediate ? 400 : isHidden ? 15000 : isIdle ? 4200 : 2200;
      const jitterMs = Math.floor(Math.random() * 500);
      const backoffMs = Math.min(6000, errorBackoff * 1500);
      pollTimer = setTimeout(doHeartbeat, baseMs + jitterMs + backoffMs);
    };

    const doHeartbeat = async () => {
      if (cancelled) return;
      if (socketConnectedRef.current) {
        scheduleNextHeartbeat();
        return;
      }
      try {
        const res = await fetch(apiUrl(`/api/student/${code}/heartbeat`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentNumber,
            avatar: avatarRef.current,
            clientVersion: viewVersionRef.current,
            ...latestPosRef.current
          })
        });
        if (!res.ok) {
          errorBackoff = Math.min(4, errorBackoff + 1);
          scheduleNextHeartbeat();
          return;
        }
        errorBackoff = 0;
        const data = await res.json();
        if (Array.isArray(data.players) && data.players.length > 0) {
          setPlayers(data.players);
        }
        if (data.version) viewVersionRef.current = data.version;
        if (!data.unchanged && data.view) {
          setView(data.view);
          const newestGift = data.view.teacherGifts?.[0];
          if (newestGift && newestGift.id !== lastGiftIdRef.current) {
            lastGiftIdRef.current = newestGift.id;
            setGiftPopup(newestGift);
          }
        }
      } catch {
        errorBackoff = Math.min(4, errorBackoff + 1);
      } finally {
        scheduleNextHeartbeat();
      }
    };

    const sendLeaveBeacon = () => {
      try {
        const blob = new Blob([JSON.stringify({ studentNumber })], { type: 'application/json' });
        navigator.sendBeacon?.(apiUrl(`/api/student/${code}/leave`), blob);
      } catch {
        // ignore
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden && !socketConnectedRef.current) {
        scheduleNextHeartbeat(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', sendLeaveBeacon);
    scheduleNextHeartbeat(true);

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', sendLeaveBeacon);
      sendLeaveBeacon();
      socket.disconnect();
    };
  }, [code, studentNumber]);

  const handleMove = (pos) => {
    latestPosRef.current = pos;
    lastMoveTimeRef.current = Date.now();
    if (socketConnectedRef.current) {
      socketRef.current?.emit('student:move', pos);
    }
  };

  const handleEmote = async (emoteIcon) => {
    const expiresAt = Date.now() + 3500;
    setPlayers((prev) =>
      prev.map((p) =>
        Number(p.studentNumber) === Number(studentNumber)
          ? { ...p, emote: emoteIcon, emoteExpiresAt: expiresAt }
          : p
      )
    );
    if (socketConnectedRef.current) {
      socketRef.current?.emit('student:emote', { emote: emoteIcon });
    } else {
      fetch(apiUrl(`/api/student/${code}/emote`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentNumber, emote: emoteIcon })
      }).catch(() => {});
    }
  };

  const handleAvatarChange = (newAvatar) => {
    setAvatar(newAvatar);
    if (socketConnectedRef.current) {
      socketRef.current?.emit('student:avatar', { avatar: newAvatar });
    } else {
      fetch(apiUrl('/api/student/join'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, studentNumber, avatar: newAvatar })
      }).catch(() => {});
    }
    showToast('귀여운 캐릭터로 변신했어요! ✨');
  };

  const customBadWords = view?.customBadWords || [];

  // 실시간 입력 미리보기 비속어 감지 (학생에게 즉시 친절한 경고 표시)
  const liveComposeCheck = useMemo(
    () => checkProfanity(composeText, customBadWords),
    [composeText, customBadWords]
  );

  // 같은 항목 / 같은 문구 실시간 중복 체크
  const liveDuplicateCheck = useMemo(
    () =>
      checkDuplicateMessage(view?.outbox || [], {
        toNumber: composeTo,
        type: composeType,
        tag: composeTag,
        content: composeText
      }),
    [view?.outbox, composeTo, composeType, composeTag, composeText]
  );

  // 현재 선택한 친구+감정 유형에서 이미 보낸 항목(태그) 집합
  const usedTagsForTarget = useMemo(() => {
    const set = new Set();
    for (const m of view?.outbox || []) {
      if (Number(m.toNumber) === Number(composeTo) && m.type === composeType && !m.hiddenByTeacher) {
        set.add(String(m.tag || '').trim());
      }
    }
    return set;
  }, [view?.outbox, composeTo, composeType]);

  const pickFirstUnusedTag = (targetNum, typeKey) => {
    const tags = EMOTION_TEMPLATES[typeKey]?.tags || [];
    const used = new Set(
      (view?.outbox || [])
        .filter((m) => Number(m.toNumber) === Number(targetNum) && m.type === typeKey && !m.hiddenByTeacher)
        .map((m) => String(m.tag || '').trim())
    );
    return tags.find((t) => !used.has(t)) || tags[0] || '';
  };

  const openComposeFor = (targetNum, defaultType = 'thanks') => {
    const safeTarget =
      targetNum && Number(targetNum) !== Number(studentNumber)
        ? Number(targetNum)
        : studentNumber === 1
          ? 2
          : 1;
    setComposeTo(safeTarget);
    setComposeType(defaultType);
    setComposeTag(pickFirstUnusedTag(safeTarget, defaultType));
    setComposeText('');
    setComposePublic(defaultType === 'thanks');
    setActiveModal('compose');
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!composeText.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl(`/api/student/${code}/messages`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromNumber: studentNumber,
          toNumber: Number(composeTo),
          type: composeType,
          tag: composeTag,
          content: composeText.trim(),
          isPublic: composeType === 'thanks' ? composePublic : false
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.profanity) {
          setWarningPopup({
            matchedWords: data.matchedWords || [],
            suggestion: data.suggestion,
            warningCount: data.warningCount || 1,
            autoMuted: data.autoMuted
          });
          refreshView();
        } else {
          showToast(data.error || '보내기에 실패했어요.', 'warn');
        }
        return;
      }
      setView(data.view);
      setActiveModal(null);
      setComposeText('');
      const ptsMsg =
        data.gainedHappiness > 0
          ? `💛 행복 포인트 +${data.gainedHappiness}`
          : `🍎 사과 포인트 +${data.gainedApple}`;
      showToast(`${composeTo}번 친구에게 마음을 보냈어요! (${ptsMsg})`, 'celebrate');
    } catch {
      showToast('서버와 연결이 잠시 불안정해요.', 'warn');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReconcile = async (msg) => {
    const replyText = (replyDrafts[msg.id] || '').trim();
    try {
      const res = await fetch(apiUrl(`/api/student/${code}/messages/${msg.id}/reconcile`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentNumber, replyText })
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.profanity) {
          setWarningPopup({
            matchedWords: data.matchedWords || [],
            suggestion: data.suggestion,
            warningCount: data.warningCount || 1,
            autoMuted: data.autoMuted
          });
          refreshView();
        } else {
          showToast(data.error || '처리에 실패했어요.', 'warn');
        }
        return;
      }
      setView(data.view);
      showToast(
        msg.type === 'thanks'
          ? '💛 고마움에 답장을 보냈어요! 행복 포인트 +10'
          : '🤝 따뜻한 화해가 이루어졌어요! 사과 포인트 +20, 행복 포인트 +10',
        'celebrate'
      );
    } catch {
      showToast('네트워크 오류가 발생했어요.', 'warn');
    }
  };

  const classPoints = view?.classPoints || { applePoints: 0, happinessPoints: 0 };
  const totalClassPoints = classPoints.applePoints + classPoints.happinessPoints;
  const treeStage = getTreeStage(totalClassPoints);
  const me = view?.me || { applePoints: 0, happinessPoints: 0, warningCount: 0 };
  const badges = getStudentBadges(me);
  const pendingInboxCount = (view?.inbox || []).filter((m) => m.status !== 'reconciled').length;
  const currentAvatarObj = CHARACTER_AVATARS.find((a) => a.id === avatar) || CHARACTER_AVATARS[0];

  const friendNumbers = useMemo(() => {
    const max = view?.studentCount || 25;
    return Array.from({ length: max }, (_, i) => i + 1).filter((n) => n !== Number(studentNumber));
  }, [view?.studentCount, studentNumber]);

  const onlineSet = useMemo(() => new Set(players.map((p) => Number(p.studentNumber))), [players]);

  const sentActivities = view?.sentActivities || [];
  const unsentNumbers = useMemo(() => {
    const raw = Array.isArray(view?.unsentNumbers) ? view.unsentNumbers : [];
    // 현재 접속 중인데 아직 안 보낸 학생을 위쪽으로 정렬
    return [...raw].sort((a, b) => {
      const aOn = onlineSet.has(a) ? 0 : 1;
      const bOn = onlineSet.has(b) ? 0 : 1;
      return aOn !== bOn ? aOn - bOn : a - b;
    });
  }, [view?.unsentNumbers, onlineSet]);

  const myRepliedOutbox = useMemo(
    () => (view?.outbox || []).filter((m) => m.status === 'reconciled'),
    [view?.outbox]
  );
  const myPendingInbox = useMemo(
    () => (view?.inbox || []).filter((m) => m.status !== 'reconciled'),
    [view?.inbox]
  );
  const allRepliedActivities = useMemo(
    () => sentActivities.filter((a) => a.status === 'reconciled'),
    [sentActivities]
  );

  const handleDownloadMyCard = () => {
    downloadStudentCardPng({
      className: view?.name || 'AppleTree',
      code,
      studentNumber,
      avatarObj: currentAvatarObj,
      me,
      badges,
      classPoints,
      themeId: view?.theme || 'spring',
      teacherGifts: view?.teacherGifts || []
    });
    showToast('📸 내 학기말 활동 카드가 이미지(PNG)로 저장되었어요!');
  };

  const handlePrintMyCard = () => {
    openPrintableReport({
      title: `${currentAvatarObj.emoji} ${studentNumber}번 친구의 학기말 마음 성장 카드`,
      subtitle: `${view?.name || 'AppleTree'} (${code}) · 우리 반 사과나무 Lv.${treeStage.current.level} ${treeStage.current.name}`,
      stats: [
        { label: '🍎 내 사과 포인트', value: `${me.applePoints}점` },
        { label: '💛 내 행복 포인트', value: `${me.happinessPoints}점` },
        { label: '💌 친구에게 보낸 마음', value: `${me.sentCount || 0}건` },
        { label: '🤝 따뜻한 화해 성공', value: `${me.reconciledCount || 0}회` }
      ],
      highlights: [
        ...(badges.length > 0
          ? [{ head: '🏅 획득한 배지', body: badges.map((b) => `${b.icon} ${b.label}`).join(' · ') }]
          : []),
        ...(view?.teacherGifts || []).slice(0, 2).map((g) => ({
          head: `🎁 선생님의 응원 선물 (${g.pointType === 'apple' ? '🍎 사과' : '💛 행복'} +${g.amount})`,
          body: g.message
        })),
        ...(view?.inbox || [])
          .filter((m) => m.type === 'thanks')
          .slice(0, 2)
          .map((m) => ({ head: `💛 ${m.fromNumber}번 친구의 고마움`, body: m.content }))
      ],
      footerNote: '🔒 개인정보 없이 학급 코드와 학생 번호로 기록된 AppleTree 학기말 활동 카드'
    });
  };

  return (
    <div className="student-world">
      {/* 상단 HUD */}
      <header className="world-hud">
        <div className="hud-left">
          <div className="class-badge">
            <span className="class-code-tag">{code}</span>
            <strong>{view?.name || 'AppleTree'}</strong>
          </div>
          <button className="me-pill" onClick={() => setActiveModal('badges')} title="내 캐릭터와 배지 보기">
            <span className="me-emoji">{currentAvatarObj.emoji}</span>
            <span>{studentNumber}번</span>
          </button>
        </div>

        {/* 중앙: 우리 반 AppleTree 성장 바 (Lv.1~100) */}
        <button className="tree-progress-hud" onClick={() => setActiveModal('tree')}>
          <div className="tree-hud-top">
            <span>
              {treeStage.current.badge} <strong>Lv.{treeStage.current.level}/{MAX_TREE_LEVEL} {treeStage.current.name}</strong>
            </span>
            <span className="tree-hud-pts">
              🍎 {classPoints.applePoints} · 💛 {classPoints.happinessPoints}
            </span>
          </div>
          <div className="tree-bar-track">
            <div className="tree-bar-fill" style={{ width: `${treeStage.progress}%` }} />
          </div>
        </button>

        {/* 우측: 내 포인트 & 3D/2D 전환 & 나가기 */}
        <div className="hud-right">
          <button
            className={`hud-icon-btn mode-3d-btn ${viewMode === '3d' ? 'is-3d' : ''}`}
            onClick={() => setViewMode((m) => (m === '3d' ? '2d' : '3d'))}
            title="3D 입체 뷰 / 2D 클래식 뷰 전환"
          >
            <Box size={16} />
            <span>{viewMode === '3d' ? '3D 입체' : '2D 뷰'}</span>
          </button>
          <div className="point-chip apple" title="내 사과 포인트">
            🍎 <strong>{me.applePoints}</strong>
          </div>
          <div className="point-chip happy" title="내 행복 포인트">
            💛 <strong>{me.happinessPoints}</strong>
          </div>
          <button className="hud-icon-btn" onClick={() => setActiveModal('friends')} title="우리 반 친구들">
            <Users size={18} />
            <span>{players.length}</span>
          </button>
          <button className="hud-icon-btn" onClick={() => setActiveModal('inbox')} title="내 마음 편지함">
            <Mail size={18} />
            {pendingInboxCount > 0 && <em className="notif-dot">{pendingInboxCount}</em>}
          </button>
          <button className="hud-icon-btn exit" onClick={onExit} title="나가기">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* 상태 알림 바 (교사 동결 / 경고 뮤트) */}
      {view?.frozen && (
        <div className="status-banner frozen">
          ⏸️ 선생님이 잠시 활동을 멈춰두었어요. 선생님 안내를 들어 주세요!
        </div>
      )}
      {view?.isMuted && (
        <div className="status-banner muted">
          🔇 비속어 경고 누적으로 채팅·편지 전송이 잠시 제한되었어요. 선생님께 말씀드려 주세요!
        </div>
      )}

      {/* 토스트 알림 */}
      {toast && <div className={`world-toast ${toast.kind}`}>{toast.text}</div>}

      {/* 메인 맵 + 우측 소통 패널 */}
      <div className="world-body">
        <div className="map-stage">
          {viewMode === '3d' ? (
            <AppleTreeMap3D
              myNumber={studentNumber}
              myAvatar={avatar}
              mySentCount={me.sentCount || 0}
              themeId={view?.theme || 'spring'}
              players={players}
              classPoints={classPoints}
              publicFruits={view?.publicFruits || []}
              effects={effects}
              customCharGlbUrl={customCharGlbUrl}
              customTreeGlbUrl={customTreeGlbUrl}
              onMove={handleMove}
              onSelectStudent={(targetNum) => openComposeFor(targetNum, 'thanks')}
              onOpenTree={() => setActiveModal('tree')}
              onOpenMailbox={() => setActiveModal('inbox')}
            />
          ) : (
            <AppleTreeMap
              myNumber={studentNumber}
              myAvatar={avatar}
              mySentCount={me.sentCount || 0}
              themeId={view?.theme || 'spring'}
              players={players}
              classPoints={classPoints}
              publicFruits={view?.publicFruits || []}
              effects={effects}
              onMove={handleMove}
              onSelectStudent={(targetNum) => openComposeFor(targetNum, 'thanks')}
              onOpenTree={() => setActiveModal('tree')}
              onOpenMailbox={() => setActiveModal('inbox')}
            />
          )}

          {/* 하단 빠른 액션 플로팅 바 */}
          <div className="floating-action-dock">
            <button className="dock-btn happy" onClick={() => openComposeFor(null, 'thanks')}>
              💛 고마움 전하기
            </button>
            <button className="dock-btn apple" onClick={() => openComposeFor(null, 'apology')}>
              🍎 사과 · 서운함 전하기
            </button>
            <button className="dock-btn mail" onClick={() => setActiveModal('inbox')}>
              💌 내 편지함
              {pendingInboxCount > 0 && <span className="dock-badge">{pendingInboxCount}</span>}
            </button>
            <button className="dock-btn tree" onClick={() => setActiveModal('tree')}>
              🌳 사과나무 열매 ({view?.publicFruits?.length || 0})
            </button>
            <button className="dock-btn badge-btn" onClick={() => setActiveModal('badges')}>
              <Award size={16} /> 배지·카드 ({badges.length})
            </button>
          </div>
        </div>

        {/* 우측: 실시간 보낸 내용 · 안 보낸 사람 리스트 · 답장 온 현황 대시보드 */}
        <aside className="plaza-sidebar dashboard-sidebar">
          <div className="sidebar-header">
            <Users size={17} />
            <strong>실시간 활동 대시보드</strong>
            <span className="online-pill">🟢 접속 {players.length}명</span>
          </div>

          {/* 3칸 미니 KPI + 탭 전환 */}
          <div className="side-kpi-tabs">
            <button
              type="button"
              className={`side-kpi-btn ${sidebarTab === 'sent' ? 'active' : ''}`}
              onClick={() => setSidebarTab('sent')}
            >
              <span>💌 보낸 내용</span>
              <strong>{sentActivities.length}건</strong>
            </button>
            <button
              type="button"
              className={`side-kpi-btn ${sidebarTab === 'unsent' ? 'active' : ''}`}
              onClick={() => setSidebarTab('unsent')}
            >
              <span>⏳ 안 보낸 사람</span>
              <strong>{unsentNumbers.length}명</strong>
            </button>
            <button
              type="button"
              className={`side-kpi-btn ${sidebarTab === 'replies' ? 'active' : ''}`}
              onClick={() => setSidebarTab('replies')}
            >
              <span>💬 답장 현황</span>
              <strong>{myRepliedOutbox.length}/{allRepliedActivities.length}</strong>
            </button>
          </div>

          {/* 이모티콘 리액션 바 */}
          <div className="emote-strip" title="맵 위 이모티콘 표현">
            {QUICK_EMOTES.map((em) => (
              <button
                key={em.id}
                className="emote-btn"
                onClick={() => handleEmote(em.icon)}
                title={em.label}
              >
                {em.icon}
              </button>
            ))}
          </div>

          {/* 들어온 학생 번호 실시간 컴팩트 바 */}
          <div className="sidebar-section compact-online">
            <div className="sidebar-subhead">
              <span>🟢 들어온 학생 번호 ({players.length}명)</span>
              <small>클릭해 보내기</small>
            </div>
            <div className="online-roster-chips compact">
              {[...players]
                .sort((a, b) => Number(a.studentNumber) - Number(b.studentNumber))
                .map((p) => {
                  const num = Number(p.studentNumber);
                  const isMe = num === Number(studentNumber);
                  const av = CHARACTER_AVATARS.find((a) => a.id === p.avatar) || CHARACTER_AVATARS[0];
                  const sent = isMe ? Math.max(me.sentCount || 0, p.sentCount || 0) : (p.sentCount || 0);
                  return (
                    <button
                      key={num}
                      type="button"
                      className={`online-student-chip ${isMe ? 'mine' : ''}`}
                      onClick={() => !isMe && openComposeFor(num, 'thanks')}
                      disabled={isMe}
                      title={isMe ? '내 캐릭터' : `${num}번 친구에게 마음 전하기`}
                    >
                      <span>{av.emoji}</span>
                      <strong>{num}번{isMe ? '(나)' : ''}</strong>
                      <em className="chip-sent">💌{sent}</em>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* 탭 1: 실시간 보낸 내용 */}
          {sidebarTab === 'sent' && (
            <div className="sidebar-section feed-grow">
              <div className="sidebar-subhead">
                <span>💌 실시간 보낸 내용</span>
                <small>최신순 {sentActivities.length}건</small>
              </div>
              <div className="activity-feed">
                {sentActivities.length === 0 ? (
                  <div className="empty-chat">
                    아직 보낸 마음이 없어요.<br />친구에게 첫 마음을 전해 보아요 🌱
                  </div>
                ) : (
                  sentActivities.map((act) => {
                    const typeCfg = EMOTION_TEMPLATES[act.type];
                    return (
                      <div
                        key={act.id}
                        className={`activity-row type-${act.type} ${act.isMine ? 'mine' : ''}`}
                      >
                        <div className="activity-row-top">
                          <span className="chat-num">
                            {act.fromNumber}번{act.toNumber ? ` → ${act.toNumber}번` : ''}
                          </span>
                          <span className={`activity-type-badge type-${act.type}`}>
                            {typeCfg?.label || act.type}
                          </span>
                          {act.status === 'reconciled' && (
                            <span className="activity-reconciled" title="답장/화해 완료">🤝</span>
                          )}
                        </div>
                        {act.tag && <div className="activity-item-tag">#{act.tag}</div>}
                        {act.content ? (
                          <p className="activity-body-text">{act.content}</p>
                        ) : (
                          <p className="activity-body-secret">🔒 1:1 비공개 마음 전달됨</p>
                        )}
                        {act.replyText && (
                          <div className="activity-inline-reply">💬 답장: {act.replyText}</div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 탭 2: 안 보낸 사람 리스트 */}
          {sidebarTab === 'unsent' && (
            <div className="sidebar-section feed-grow">
              <div className="sidebar-subhead">
                <span>⏳ 아직 안 보낸 사람 ({unsentNumbers.length}명)</span>
                <small>참여 {Math.max(0, (view?.studentCount || 0) - unsentNumbers.length)}/{view?.studentCount || 0}명</small>
              </div>

              {unsentNumbers.includes(Number(studentNumber)) && (
                <button
                  type="button"
                  className="unsent-self-cta"
                  onClick={() => openComposeFor(null, 'thanks')}
                >
                  🌱 나도 아직 안 보냈어요! 첫 마음 보내기
                </button>
              )}

              <div className="unsent-grid">
                {unsentNumbers.length === 0 ? (
                  <div className="empty-chat" style={{ gridColumn: '1 / -1' }}>
                    🎉 우리 반 모두가 마음을 보냈어요! 최고예요!
                  </div>
                ) : (
                  unsentNumbers.map((num) => {
                    const isOnline = onlineSet.has(num);
                    const isMe = num === Number(studentNumber);
                    return (
                      <button
                        key={num}
                        type="button"
                        className={`unsent-num-card ${isOnline ? 'online' : ''} ${isMe ? 'mine' : ''}`}
                        onClick={() => (isMe ? openComposeFor(null, 'thanks') : openComposeFor(num, 'thanks'))}
                        title={isMe ? '친구에게 첫 마음 보내기' : `${num}번 친구에게 마음 보내 응원하기`}
                      >
                        <span className="unsent-status-dot" />
                        <strong>{num}번{isMe ? '(나)' : ''}</strong>
                        <small>{isOnline ? '접속 중' : '미전송'}</small>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 탭 3: 답장 온 현황 대시보드 */}
          {sidebarTab === 'replies' && (
            <div className="sidebar-section feed-grow">
              <div className="reply-dash-summary">
                <div className="rds-card good">
                  <span>내 편지 답장 옴</span>
                  <strong>{myRepliedOutbox.length}건</strong>
                </div>
                <div className="rds-card wait">
                  <span>내가 답장할 편지</span>
                  <strong>{myPendingInbox.length}건</strong>
                </div>
                <div className="rds-card total">
                  <span>우리 반 화해·답장</span>
                  <strong>{allRepliedActivities.length}건</strong>
                </div>
              </div>

              <div className="activity-feed">
                {myPendingInbox.length > 0 && (
                  <div className="reply-pending-banner">
                    <span>💌 아직 답장하지 않은 받은 편지가 {myPendingInbox.length}건 있어요!</span>
                    <button
                      type="button"
                      className="mini-pill-btn"
                      onClick={() => {
                        setMailTab('inbox');
                        setActiveModal('inbox');
                      }}
                    >
                      답장하기
                    </button>
                  </div>
                )}

                <div className="sidebar-subhead" style={{ marginTop: 4 }}>
                  <span>📬 나에게 답장 온 현황 ({myRepliedOutbox.length})</span>
                </div>
                {myRepliedOutbox.length === 0 ? (
                  <div className="reply-empty-mini">
                    아직 내가 보낸 편지에 도착한 답장이 없어요.
                  </div>
                ) : (
                  myRepliedOutbox.map((m) => (
                    <div key={m.id} className="activity-row reply-arrived-card">
                      <div className="activity-row-top">
                        <span className="chat-num">{m.toNumber}번 친구 답장</span>
                        <span className="activity-reconciled">🤝 완료</span>
                      </div>
                      <div className="activity-item-tag">내가 보낸 항목: #{m.tag || '마음'}</div>
                      <div className="activity-inline-reply">💬 “{m.replyText}”</div>
                    </div>
                  ))
                )}

                <div className="sidebar-subhead" style={{ marginTop: 8 }}>
                  <span>🌳 우리 반 전체 답장·화해 완료 ({allRepliedActivities.length})</span>
                </div>
                {allRepliedActivities.length === 0 ? (
                  <div className="reply-empty-mini">
                    아직 화해·답장이 완료된 편지가 없어요.
                  </div>
                ) : (
                  allRepliedActivities.map((act) => (
                    <div key={act.id} className={`activity-row type-${act.type}`}>
                      <div className="activity-row-top">
                        <span className="chat-num">
                          {act.fromNumber}번{act.toNumber ? ` ↔ ${act.toNumber}번` : ''}
                        </span>
                        <span className="activity-reconciled">🤝 완료</span>
                      </div>
                      <div className="activity-item-tag">#{act.tag || '마음 나누기'}</div>
                      {act.replyText && (
                        <div className="activity-inline-reply">💬 {act.replyText}</div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* ---------- 모달 1: 감정 나누기 (고마움 / 사과 / 서운함) ---------- */}
      {activeModal === 'compose' && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="modal-card compose-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>💌 친구에게 마음 전하기</h3>
              <button className="close-x" onClick={() => setActiveModal(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="emotion-type-tabs">
              {Object.entries(EMOTION_TEMPLATES).map(([key, cfg]) => (
                <button
                  type="button"
                  key={key}
                  className={`emotion-tab ${composeType === key ? 'active' : ''} type-${key}`}
                  onClick={() => {
                    setComposeType(key);
                    setComposeTag(pickFirstUnusedTag(composeTo, key));
                    setComposePublic(key === 'thanks');
                  }}
                >
                  {cfg.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSendMessage} className="compose-form">
              <div className="form-row-2">
                <label className="field">
                  <span>받는 친구 번호</span>
                  <select
                    value={composeTo}
                    onChange={(e) => {
                      const nextTo = Number(e.target.value);
                      setComposeTo(nextTo);
                      setComposeTag(pickFirstUnusedTag(nextTo, composeType));
                    }}
                  >
                    {friendNumbers.map((num) => (
                      <option key={num} value={num}>
                        {num}번 친구 {onlineSet.has(num) ? '🟢(광장 접속 중)' : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>마음 스티커 (같은 항목 중복 불가)</span>
                  <select value={composeTag} onChange={(e) => setComposeTag(e.target.value)}>
                    {EMOTION_TEMPLATES[composeType].tags.map((t) => {
                      const alreadyUsed = usedTagsForTarget.has(t);
                      return (
                        <option key={t} value={t} disabled={alreadyUsed}>
                          {t} {alreadyUsed ? '✅ (이미 보낸 항목)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>

              <div className="nvc-templates">
                <span className="nvc-title">✨ 이렇게 시작해 볼까요? (클릭하면 자동 입력)</span>
                <div className="nvc-chips">
                  {EMOTION_TEMPLATES[composeType].prompts.map((p, idx) => (
                    <button
                      type="button"
                      key={idx}
                      className="nvc-chip"
                      onClick={() => setComposeText(p)}
                    >
                      “{p}”
                    </button>
                  ))}
                </div>
              </div>

              <label className="field">
                <span>진심을 담은 메시지</span>
                <textarea
                  rows={4}
                  value={composeText}
                  onChange={(e) => setComposeText(e.target.value)}
                  placeholder="상대방의 마음을 배려하며 따뜻하게 적어 보아요."
                  maxLength={300}
                  required
                />
              </label>

              {liveComposeCheck.blocked && (
                <div className="inline-profanity-warn big">
                  <AlertTriangle size={18} />
                  <div>
                    <strong>잠깐! 상처를 줄 수 있는 표현이 들어있어요.</strong>
                    <p>{liveComposeCheck.suggestion}</p>
                  </div>
                </div>
              )}

              {liveDuplicateCheck.isDuplicate && (
                <div className="inline-duplicate-warn">
                  <AlertTriangle size={16} />
                  <span>{liveDuplicateCheck.message}</span>
                </div>
              )}

              {composeType === 'thanks' ? (
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={composePublic}
                    onChange={(e) => setComposePublic(e.target.checked)}
                  />
                  <span>🌳 우리 반 AppleTree에 반짝이는 고마움 열매로 함께 걸기</span>
                </label>
              ) : (
                <div className="privacy-notice-box">
                  <Lock size={15} />
                  <span>
                    서운함·사과 편지는 <strong>받는 친구와 선생님만</strong> 볼 수 있는 1:1 비밀 편지로 안전하게 전달돼요.
                    친구가 화해 버튼을 누르면 나무에 익명의 사과 열매가 열려요! 🍎
                  </span>
                </div>
              )}

              <div className="modal-actions">
                <button type="button" className="secondary-btn" onClick={() => setActiveModal(null)}>
                  취소
                </button>
                <button
                  type="submit"
                  className="primary-btn"
                  disabled={submitting || !composeText.trim() || liveDuplicateCheck.isDuplicate}
                >
                  {submitting
                    ? '보내는 중...'
                    : composeType === 'thanks'
                      ? '💛 고마움 보내기 (+15 행복)'
                      : '🍎 사과·마음 전하기 (+15 사과)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------- 모달 2: 내 편지함 (받은 마음 / 보낸 마음 + 화해하기) ---------- */}
      {activeModal === 'inbox' && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="modal-card wide-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>💌 {studentNumber}번 친구의 마음 편지함</h3>
              <button className="close-x" onClick={() => setActiveModal(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="sub-tabs">
              <button
                className={`sub-tab ${mailTab === 'inbox' ? 'active' : ''}`}
                onClick={() => setMailTab('inbox')}
              >
                받은 마음 ({view?.inbox?.length || 0})
              </button>
              <button
                className={`sub-tab ${mailTab === 'outbox' ? 'active' : ''}`}
                onClick={() => setMailTab('outbox')}
              >
                보낸 마음 ({view?.outbox?.length || 0})
              </button>
              <button
                className={`sub-tab ${mailTab === 'gifts' ? 'active' : ''}`}
                onClick={() => setMailTab('gifts')}
              >
                🎁 선생님 선물 ({view?.teacherGifts?.length || 0})
              </button>
            </div>

            {mailTab === 'gifts' ? (
              <div className="mail-list">
                {(view?.teacherGifts || []).length === 0 ? (
                  <div className="empty-state">아직 받은 선생님 칭찬 선물이 없어요.</div>
                ) : (
                  view.teacherGifts.map((g) => (
                    <div key={g.id} className="mail-card gift-card">
                      <div className="mail-card-top">
                        <span className="type-pill type-gift">
                          🎁 {g.targetNumber === 'all' ? '우리 반 전체 선물' : '선생님의 특별 칭찬'}
                        </span>
                        <span className="reconciled-pill">
                          {g.pointType === 'apple' ? `🍎 사과 +${g.amount}` : `💛 행복 +${g.amount}`}
                        </span>
                      </div>
                      <p className="mail-content">{g.message}</p>
                    </div>
                  ))
                )}
              </div>
            ) : (
            <div className="mail-list">
              {(mailTab === 'inbox' ? view?.inbox : view?.outbox)?.length === 0 ? (
                <div className="empty-state">
                  아직 편지가 없어요. 친구에게 먼저 따뜻한 마음을 보내 볼까요? 🌱
                </div>
              ) : (
                (mailTab === 'inbox' ? view?.inbox : view?.outbox).map((m) => (
                  <div key={m.id} className={`mail-card type-${m.type}`}>
                    <div className="mail-card-top">
                      <span className={`type-pill type-${m.type}`}>
                        {EMOTION_TEMPLATES[m.type]?.label || m.type}
                      </span>
                      <span className="mail-who">
                        {mailTab === 'inbox' ? `${m.fromNumber}번 친구가 보냄` : `${m.toNumber}번 친구에게 보냄`}
                      </span>
                      {m.status === 'reconciled' && (
                        <span className="reconciled-pill">
                          <CheckCircle2 size={14} /> {m.type === 'thanks' ? '답장 완료' : '화해 완료 🍎'}
                        </span>
                      )}
                    </div>
                    {m.tag && <div className="mail-tag">#{m.tag}</div>}
                    <p className="mail-content">{m.content}</p>

                    {m.status === 'reconciled' && m.replyText && (
                      <div className="mail-reply-box">
                        <strong>💬 답장:</strong> {m.replyText}
                      </div>
                    )}

                    {mailTab === 'inbox' && m.status !== 'reconciled' && (
                      <div className="reconcile-bar">
                        <input
                          type="text"
                          placeholder={
                            m.type === 'thanks'
                              ? '고마운 답장을 적어보아요 (선택)'
                              : '따뜻한 화해 답장을 적어보아요 (선택)'
                          }
                          value={replyDrafts[m.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          maxLength={150}
                        />
                        <button className="reconcile-btn" onClick={() => handleReconcile(m)}>
                          {m.type === 'thanks' ? '💛 고마워 답장 (+10)' : '🤝 마음 받았어 / 화해 (+20🍎)'}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- 모달 3: 우리 반 AppleTree 성장 & 열매 보기 ---------- */}
      {activeModal === 'tree' && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="modal-card wide-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>🌳 우리 반 AppleTree 열매 광장</h3>
              <button className="close-x" onClick={() => setActiveModal(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="tree-summary-banner">
              <div className="tree-stage-badge">{treeStage.current.badge}</div>
              <div className="tree-stage-info">
                <h4>
                  Lv.{treeStage.current.level} / {MAX_TREE_LEVEL} · {treeStage.current.name}
                </h4>
                <p>{treeStage.current.description}</p>
                <div className="tree-bar-track large">
                  <div className="tree-bar-fill" style={{ width: `${treeStage.progress}%` }} />
                </div>
                <div className="tree-point-row">
                  <span>🍎 학급 사과 포인트: <strong>{classPoints.applePoints}</strong></span>
                  <span>💛 학급 행복 포인트: <strong>{classPoints.happinessPoints}</strong></span>
                  {treeStage.next ? (
                    <span>Lv.{treeStage.next.level}까지 {Math.max(0, treeStage.next.minPoints - totalClassPoints)}점!</span>
                  ) : (
                    <span>👑 최고 레벨 Lv.100 달성!</span>
                  )}
                </div>
              </div>
            </div>

            <div className="tier-roadmap-strip">
              {TREE_TIERS.map((t) => {
                const unlocked = treeStage.current.level >= t.minLevel;
                const isNow = treeStage.current.tier === t.tier;
                return (
                  <div key={t.tier} className={`tier-pill ${unlocked ? 'unlocked' : ''} ${isNow ? 'current' : ''}`}>
                    <span>{t.badge}</span>
                    <small>Lv.{t.minLevel}</small>
                  </div>
                );
              })}
            </div>

            <h4 className="section-mini-title">✨ 사과나무에 열린 따뜻한 열매들 ({view?.publicFruits?.length || 0})</h4>
            <div className="fruit-grid">
              {(view?.publicFruits || []).length === 0 ? (
                <div className="empty-state">아직 열린 열매가 없어요. 첫 번째 고마움 열매를 달아 보세요!</div>
              ) : (
                view.publicFruits.map((f) => (
                  <div key={f.id} className={`fruit-card ${f.isReconciledFruit ? 'reconciled' : 'thanks'}`}>
                    <div className="fruit-head">
                      <span className="fruit-icon">{f.isReconciledFruit ? '🍎' : '💛'}</span>
                      <strong>
                        {f.isReconciledFruit
                          ? '비밀 화해 사과 열매'
                          : `${f.fromNumber}번 → ${f.toNumber}번`}
                      </strong>
                    </div>
                    {f.tag && !f.isReconciledFruit && <span className="fruit-tag">#{f.tag}</span>}
                    <p>{f.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---------- 모달 4: 내 배지 & 캐릭터 변경 ---------- */}
      {activeModal === 'badges' && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>🏅 {studentNumber}번의 성장 기록 & 캐릭터</h3>
              <button className="close-x" onClick={() => setActiveModal(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="my-stats-grid">
              <div className="stat-box apple">
                <span>🍎 사과 포인트</span>
                <strong>{me.applePoints}</strong>
              </div>
              <div className="stat-box happy">
                <span>💛 행복 포인트</span>
                <strong>{me.happinessPoints}</strong>
              </div>
              <div className="stat-box">
                <span>💌 보낸 마음</span>
                <strong>{me.sentCount || 0}</strong>
              </div>
              <div className="stat-box">
                <span>🤝 화해 성공</span>
                <strong>{me.reconciledCount || 0}</strong>
              </div>
            </div>

            <div className="badge-section">
              <h4>획득한 배지</h4>
              {badges.length === 0 ? (
                <p className="muted-text">친구에게 첫 마음을 전하면 배지를 받을 수 있어요!</p>
              ) : (
                <div className="badge-chips">
                  {badges.map((b) => (
                    <span key={b.id} className="badge-pill">
                      {b.icon} {b.label}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="badge-section">
              <h4>📸 학기말 활동 결과 카드 저장</h4>
              <p className="muted-text" style={{ marginBottom: 10 }}>
                이번 학기 나의 사과·행복 포인트와 배지를 예쁜 카드로 간직할 수 있어요!
              </p>
              <div className="export-btn-row">
                <button className="primary-btn small" onClick={handleDownloadMyCard}>
                  <Download size={15} /> 이미지(PNG) 저장
                </button>
                <button className="secondary-btn small" onClick={handlePrintMyCard}>
                  <Printer size={15} /> PDF / 인쇄하기
                </button>
              </div>
            </div>

            <div className="badge-section">
              <h4>캐릭터 바꾸기 (Tripo3D 입체 피규어 스타일)</h4>
              <div className="avatar-picker-grid">
                {CHARACTER_AVATARS.map((c) => (
                  <button
                    key={c.id}
                    className={`avatar-option ${avatar === c.id && !customCharGlbUrl ? 'selected' : ''}`}
                    onClick={() => {
                      setCustomCharGlbUrl(null);
                      handleAvatarChange(c.id);
                    }}
                  >
                    <span className="avatar-emoji">{c.emoji}</span>
                    <span className="avatar-name">{c.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="badge-section tripo-box">
              <div className="tripo-head">
                <h4>🧊 Tripo 3D Studio (.glb) 내 모델 직접 불러오기</h4>
                <a
                  href="https://studio.tripo3d.ai/ko"
                  target="_blank"
                  rel="noreferrer"
                  className="tripo-link"
                >
                  Tripo Studio 열기 <ExternalLink size={13} />
                </a>
              </div>
              <p className="muted-text" style={{ marginBottom: 8 }}>
                <strong>Tripo Studio</strong>에서 만든 <code>.glb</code> 3D 모델 파일을 올리면 3D 광장의 내 캐릭터나 중앙 사과나무에 바로 입체 적용할 수 있어요!
              </p>
              <div className="tripo-prompt-tips">
                <span>💡 추천 프롬프트:</span>
                <code>귀여운 클레이 스타일 빨간 사과 요정 캐릭터, 둥글고 따뜻한 동화풍, 3D 피규어</code>
                <code>황금 사과와 빨간 사과가 주렁주렁 열린 둥근 동화풍 마법 사과나무, 3D 클레이 디오라마</code>
              </div>
              <div className="export-btn-row">
                <label className="secondary-btn small file-upload-btn">
                  <Upload size={14} /> 캐릭터 .glb 적용
                  <input
                    type="file"
                    accept=".glb,.gltf"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setCustomCharGlbUrl(URL.createObjectURL(f));
                      setViewMode('3d');
                      showToast('🧊 Tripo 3D 커스텀 캐릭터가 3D 광장에 적용되었어요!');
                    }}
                  />
                </label>
                <label className="secondary-btn small file-upload-btn">
                  <Upload size={14} /> 사과나무 .glb 적용
                  <input
                    type="file"
                    accept=".glb,.gltf"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setCustomTreeGlbUrl(URL.createObjectURL(f));
                      setViewMode('3d');
                      showToast('🌳 Tripo 3D 커스텀 사과나무가 중앙 광장에 적용되었어요!');
                    }}
                  />
                </label>
                {(customCharGlbUrl || customTreeGlbUrl) && (
                  <button
                    type="button"
                    className="ghost-small-btn"
                    onClick={() => {
                      setCustomCharGlbUrl(null);
                      setCustomTreeGlbUrl(null);
                      showToast('기본 3D 모델로 되돌렸어요!');
                    }}
                  >
                    기본값 복원
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- 모달 5: 우리 반 친구 목록 ---------- */}
      {activeModal === 'friends' && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>👥 우리 반 친구에게 바로 마음 전하기</h3>
              <button className="close-x" onClick={() => setActiveModal(null)}>
                <X size={20} />
              </button>
            </div>
            <p className="muted-text" style={{ marginBottom: 12 }}>
              광장에 아직 들어오지 않은 친구에게도 편지를 보내두면, 다음에 들어왔을 때 확인할 수 있어요!
            </p>
            <div className="friends-number-grid">
              {friendNumbers.map((num) => (
                <button
                  key={num}
                  className={`friend-num-btn ${onlineSet.has(num) ? 'online' : ''}`}
                  onClick={() => openComposeFor(num, 'thanks')}
                >
                  <span className="online-dot" />
                  <strong>{num}번</strong>
                  <small>{onlineSet.has(num) ? '접속 중' : '편지 보내기'}</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ---------- 선생님 칭찬 선물 축하 모달 ---------- */}
      {giftPopup && (
        <div className="modal-backdrop" onClick={() => setGiftPopup(null)}>
          <div className="modal-card gift-popup-modal" onClick={(e) => e.stopPropagation()}>
            <div className="gift-icon-ring">
              <Gift size={34} />
            </div>
            <h3>🎉 선생님의 칭찬 선물이 도착했어요!</h3>
            <div className="gift-points-badge">
              {giftPopup.pointType === 'apple'
                ? `🍎 사과 포인트 +${giftPopup.amount}점`
                : `💛 행복 포인트 +${giftPopup.amount}점`}
            </div>
            <p className="gift-message-quote">“{giftPopup.message}”</p>
            <button className="primary-btn large" onClick={() => setGiftPopup(null)}>
              감사히 받을게요! ✨
            </button>
          </div>
        </div>
      )}

      {/* ---------- 비속어 차단 경고 모달 ---------- */}
      {warningPopup && (
        <div className="modal-backdrop warning-backdrop" onClick={() => setWarningPopup(null)}>
          <div className="modal-card warning-modal" onClick={(e) => e.stopPropagation()}>
            <div className="warning-icon-ring">
              <AlertTriangle size={34} />
            </div>
            <h3>바르고 고운 말을 사용해 주세요!</h3>
            <p className="warning-desc">
              친구에게 상처를 줄 수 있는 표현이 감지되어 전송이 차단되었어요.
              <br />
              이 내용은 <strong>선생님 대시보드에도 안전 알림으로 기록</strong>됩니다.
            </p>
            <div className="warning-meter">
              <span>누적 경고 횟수</span>
              <strong>{warningPopup.warningCount} / 3회</strong>
            </div>
            {warningPopup.autoMuted && (
              <div className="alert-box error">
                경고가 3회 누적되어 채팅과 메시지 전송이 자동으로 일시 제한되었어요. 선생님과 이야기를 나누어 주세요.
              </div>
            )}
            <div className="gentle-tip-box">
              <Sparkles size={16} />
              <span>{warningPopup.suggestion}</span>
            </div>
            <button className="primary-btn large" onClick={() => setWarningPopup(null)}>
              고운 말로 다시 적어볼게요
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
