import React, { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import {
  ShieldAlert,
  Users,
  MessageSquareHeart,
  Trees,
  LogOut,
  PauseCircle,
  PlayCircle,
  VolumeX,
  Volume2,
  EyeOff,
  Eye,
  Plus,
  X,
  RotateCcw,
  KeyRound,
  BellRing,
  CheckCircle2,
  AlertCircle,
  Gift,
  Palette,
  Download,
  Printer,
  ArrowLeft,
  FileSpreadsheet,
  FileText
} from 'lucide-react';
import { EMOTION_TEMPLATES, getTreeStage, MAP_THEMES } from '../../shared/gameConfig.js';
import { downloadClassReportPng, openPrintableReport } from '../utils/cardExporter.js';
import { downloadClassReportExcel, downloadClassReportMarkdown } from '../utils/reportExporter.js';
import { apiUrl, getSocketPath } from '../utils/apiBase.js';

function formatTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

export default function TeacherDashboard({ session, hasPortal = false, onBackToPortal, onExit }) {
  const { code, teacherPin = '', teacherToken = '' } = session;
  const [data, setData] = useState(session.initialData);
  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'safety' | 'roster' | 'gift' | 'share'
  const [msgFilter, setMsgFilter] = useState('all'); // 'all' | 'thanks' | 'apology' | 'upset'
  const [newWord, setNewWord] = useState('');
  const [liveAlert, setLiveAlert] = useState(null);
  const [teacherNotice, setTeacherNotice] = useState('');

  // 교사 칭찬 포인트 선물 폼
  const [giftTarget, setGiftTarget] = useState('all');
  const [giftType, setGiftType] = useState('happiness');
  const [giftAmount, setGiftAmount] = useState(15);
  const [giftMessage, setGiftMessage] = useState('따뜻한 말로 친구를 배려해 주어 정말 고마워요! 💛');
  const [sendingGift, setSendingGift] = useState(false);

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-teacher-pin': teacherPin,
    ...(teacherToken ? { 'x-teacher-token': teacherToken } : {})
  };

  useEffect(() => {
    let socketConnected = false;
    let lastWarnId = session.initialData?.warnings?.[0]?.id || null;

    const socket = io({
      path: getSocketPath(),
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 2,
      timeout: 3000
    });

    socket.on('connect', () => {
      socketConnected = true;
      socket.emit('teacher:join', { code, teacherPin });
    });

    socket.on('disconnect', () => {
      socketConnected = false;
    });

    socket.on('connect_error', () => {
      socketConnected = false;
    });

    socket.on('teacher:update', (updated) => {
      setData(updated);
      if (updated?.warnings?.[0]?.id) {
        lastWarnId = updated.warnings[0].id;
      }
    });

    socket.on('teacher:warning-alert', (warning) => {
      lastWarnId = warning?.id || lastWarnId;
      setLiveAlert(warning);
    });

    // Serverless(Vercel) 버전 델타 자동 폴링 폴백 (변경 없으면 초경량 응답!)
    let currentVer = session.initialData?.version || 1;
    const poll = setInterval(async () => {
      if (socketConnected || document.hidden) return;
      try {
        const res = await fetch(apiUrl(`/api/teacher/${code}/dashboard?v=${currentVer}`), {
          headers: {
            'x-teacher-pin': teacherPin,
            ...(teacherToken ? { 'x-teacher-token': teacherToken } : {})
          }
        });
        if (!res.ok) return;
        const updated = await res.json();
        if (updated?.unchanged) {
          if (Array.isArray(updated.onlineNumbers)) {
            setData((prev) => {
              if (!prev) return prev;
              const onlineSet = new Set(updated.onlineNumbers);
              return {
                ...prev,
                onlineNumbers: updated.onlineNumbers,
                studentRoster: (prev.studentRoster || []).map((s) => ({
                  ...s,
                  online: onlineSet.has(s.number)
                }))
              };
            });
          }
          return;
        }
        if (updated?.version) currentVer = updated.version;
        setData(updated);
        const newestWarn = updated?.warnings?.[0];
        if (newestWarn && newestWarn.id !== lastWarnId) {
          lastWarnId = newestWarn.id;
          setLiveAlert(newestWarn);
        }
      } catch {
        // ignore transient error
      }
    }, 3200);

    return () => {
      clearInterval(poll);
      socket.disconnect();
    };
  }, [code, teacherPin]);

  const postAction = async (endpoint, body) => {
    const res = await fetch(apiUrl(`/api/teacher/${code}/${endpoint}`), {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(body)
    });
    if (res.ok) {
      const updated = await res.json();
      setData(updated);
    }
  };

  const handleToggleFreeze = () => {
    postAction('freeze', { frozen: !data.frozen });
  };

  const handleResetClassData = async () => {
    if (
      !window.confirm(
        `"${data?.name}" (${code}) 학급의 포인트, 편지, 경고, 선물 기록을 모두 0으로 초기화할까요?\n(학급 코드와 학급명은 유지됩니다.)`
      )
    ) {
      return;
    }
    await postAction('reset-class', {});
    showTeacherNotice('🔄 학급 활동 데이터가 깨끗하게 초기화되었어요!');
  };

  const handleToggleMute = (studentNumber, currentlyMuted) => {
    postAction('mute', { studentNumber, muted: !currentlyMuted });
  };

  const handleResetWarnings = (studentNumber) => {
    postAction('reset-warnings', { studentNumber });
  };

  const handleToggleHide = (messageId, currentlyHidden) => {
    postAction(`messages/${messageId}/hide`, { hidden: !currentlyHidden });
  };

  const handleAddBadWord = (e) => {
    e.preventDefault();
    const w = newWord.trim();
    if (!w) return;
    const nextWords = Array.from(new Set([...(data.customBadWords || []), w]));
    postAction('bad-words', { words: nextWords });
    setNewWord('');
  };

  const handleRemoveBadWord = (word) => {
    const nextWords = (data.customBadWords || []).filter((w) => w !== word);
    postAction('bad-words', { words: nextWords });
  };

  const showTeacherNotice = (msg) => {
    setTeacherNotice(msg);
    setTimeout(() => setTeacherNotice(''), 3500);
  };

  const handleThemeChange = async (themeId) => {
    await postAction('theme', { theme: themeId });
    showTeacherNotice(`🎨 우리 반 사과나무 광장 테마가 "${MAP_THEMES[themeId]?.name}"(으)로 변경되었어요!`);
  };

  const handleSendGift = async (e) => {
    e.preventDefault();
    setSendingGift(true);
    try {
      const res = await fetch(apiUrl(`/api/teacher/${code}/gift`), {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          targetNumber: giftTarget === 'all' ? 'all' : Number(giftTarget),
          pointType: giftType,
          amount: Number(giftAmount),
          message: giftMessage.trim()
        })
      });
      if (res.ok) {
        const result = await res.json();
        if (result.dashboard) setData(result.dashboard);
        showTeacherNotice(
          `🎁 ${giftTarget === 'all' ? '학급 전체' : `${giftTarget}번 학생`}에게 ${
            giftType === 'apple' ? '🍎 사과' : '💛 행복'
          } 포인트 +${giftAmount}점을 선물했어요!`
        );
      }
    } finally {
      setSendingGift(false);
    }
  };

  const handlePrintClassPdf = () => {
    const messages = data?.messages || [];
    const activeCount = (data?.studentRoster || []).filter((s) => s.sentCount > 0 || s.receivedCount > 0).length;
    openPrintableReport({
      title: `🌳 ${data?.name || '우리 반'} 학기말 AppleTree 활동 보고서`,
      subtitle: `학급 코드: ${code} · 나무 성장 단계: Lv.${treeStage.current.level} ${treeStage.current.name} (🍎 ${classPoints.applePoints} · 💛 ${classPoints.happinessPoints})`,
      stats: [
        { label: '👥 참여 학생', value: `${activeCount} / ${data?.studentCount || 0}명` },
        { label: '💛 고마움 편지', value: `${stats.thanksCount}건` },
        { label: '🤝 화해 완료', value: `${stats.reconciledCount} / ${stats.appleMsgCount}건` },
        { label: '🛡️ 비속어 자동 차단', value: `${stats.warningCount}건` }
      ],
      highlights: messages
        .filter((m) => m.isPublic && !m.hiddenByTeacher)
        .slice(0, 6)
        .map((m) => ({
          head: `💛 ${m.fromNumber}번 → ${m.toNumber}번 (${m.tag || '고마운 마음'})`,
          body: m.content
        })),
      footerNote: '🔒 학생 실명 등 개인정보가 포함되지 않은 학급 번호 기반 AppleTree 학기말 리포트'
    });
  };

  const classPoints = data?.classPoints || { applePoints: 0, happinessPoints: 0 };
  const totalPts = classPoints.applePoints + classPoints.happinessPoints;
  const treeStage = getTreeStage(totalPts);

  const stats = useMemo(() => {
    const messages = data?.messages || [];
    const thanksCount = messages.filter((m) => m.type === 'thanks').length;
    const appleMsgs = messages.filter((m) => m.type !== 'thanks');
    const reconciledCount = appleMsgs.filter((m) => m.status === 'reconciled').length;
    const lonelyStudents = (data?.studentRoster || []).filter((s) => s.receivedCount === 0);
    return {
      totalMessages: messages.length,
      thanksCount,
      appleMsgCount: appleMsgs.length,
      reconciledCount,
      warningCount: (data?.warnings || []).length,
      lonelyCount: lonelyStudents.length
    };
  }, [data]);

  const filteredMessages = useMemo(() => {
    const list = data?.messages || [];
    if (msgFilter === 'all') return list;
    return list.filter((m) => m.type === msgFilter);
  }, [data?.messages, msgFilter]);

  return (
    <div className="teacher-dashboard">
      {/* 상단 바 */}
      <header className="teacher-header">
        <div className="teacher-brand">
          {hasPortal && (
            <button className="secondary-btn small" onClick={onBackToPortal}>
              <ArrowLeft size={15} /> 내 학습 리스트
            </button>
          )}
          <span className="teacher-logo">🍎 AppleTree 교사 대시보드</span>
          <span className="teacher-class-pill">
            <strong>{data?.name}</strong> · 코드 <code>{code}</code>
          </span>
        </div>

        <div className="teacher-header-actions">
          <button
            className="secondary-btn small excel-btn"
            onClick={() => {
              downloadClassReportExcel(data);
              showTeacherNotice('📊 전체 결과 보고서를 엑셀(.xlsx) 파일로 저장했어요!');
            }}
          >
            <FileSpreadsheet size={15} /> 엑셀(.xlsx)
          </button>
          <button
            className="secondary-btn small md-btn"
            onClick={() => {
              downloadClassReportMarkdown(data);
              showTeacherNotice('📝 전체 결과 보고서를 마크다운(.md) 파일로 저장했어요!');
            }}
          >
            <FileText size={15} /> MD(.md)
          </button>
          <button
            className="secondary-btn small"
            onClick={() => {
              downloadClassReportPng(data);
              showTeacherNotice('📸 우리 반 활동 리포트 이미지(PNG)를 저장했어요!');
            }}
          >
            <Download size={15} /> PNG
          </button>
          <button className="secondary-btn small" onClick={handlePrintClassPdf}>
            <Printer size={15} /> PDF
          </button>
          <button
            className={`freeze-btn ${data?.frozen ? 'frozen' : ''}`}
            onClick={handleToggleFreeze}
          >
            {data?.frozen ? (
              <>
                <PlayCircle size={17} /> 활동 재개하기
              </>
            ) : (
              <>
                <PauseCircle size={17} /> 활동 일시 중지
              </>
            )}
          </button>
          <button
            className="secondary-btn small"
            onClick={handleResetClassData}
            title="학급 활동 데이터 0으로 초기화"
          >
            <RotateCcw size={15} /> 데이터 초기화
          </button>
          <button className="secondary-btn small" onClick={onExit}>
            <LogOut size={16} /> 나가기
          </button>
        </div>
      </header>

      {teacherNotice && <div className="teacher-notice-bar">{teacherNotice}</div>}

      {/* 실시간 비속어 경고 팝업 배너 */}
      {liveAlert && (
        <div className="live-warning-banner">
          <div className="live-warning-left">
            <BellRing size={20} />
            <div>
              <strong>🚨 실시간 비속어 차단 알림: {liveAlert.studentNumber}번 학생</strong>
              <span>
                ({liveAlert.context === 'chat' ? '광장 채팅' : liveAlert.context === 'reply' ? '답장' : '감정 편지'})
                감지 표현: [{liveAlert.matchedWords?.join(', ')}] · 누적 경고 {liveAlert.warningCountAfter}회
                {liveAlert.autoMuted ? ' (자동 제한됨)' : ''}
              </span>
            </div>
          </div>
          <div className="live-warning-right">
            <button
              className="mini-white-btn"
              onClick={() => {
                setActiveTab('safety');
                setLiveAlert(null);
              }}
            >
              상세 확인
            </button>
            <button className="close-x light" onClick={() => setLiveAlert(null)}>
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* 핵심 요약 KPI 카드 */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon green">
            <Users size={22} />
          </div>
          <div>
            <span className="kpi-label">실시간 접속 학생</span>
            <strong className="kpi-value">
              {data?.onlineNumbers?.length || 0} <small>/ {data?.studentCount}명</small>
            </strong>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon amber">
            <MessageSquareHeart size={22} />
          </div>
          <div>
            <span className="kpi-label">나눈 마음 (고마움 / 사과·화해)</span>
            <strong className="kpi-value">
              {stats.totalMessages}건{' '}
              <small>
                (💛{stats.thanksCount} · 🤝{stats.reconciledCount}/{stats.appleMsgCount})
              </small>
            </strong>
          </div>
        </div>

        <div className={`kpi-card ${stats.warningCount > 0 ? 'has-warning' : ''}`}>
          <div className="kpi-icon red">
            <ShieldAlert size={22} />
          </div>
          <div>
            <span className="kpi-label">비속어 차단 & 경고</span>
            <strong className="kpi-value">
              {stats.warningCount}건 <small>자동 필터 작동 중</small>
            </strong>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon tree">
            <Trees size={22} />
          </div>
          <div>
            <span className="kpi-label">우리 반 AppleTree (최대 Lv.100)</span>
            <strong className="kpi-value">
              Lv.{treeStage.current.level} <small>{treeStage.current.badge} 🍎{classPoints.applePoints} · 💛{classPoints.happinessPoints}</small>
            </strong>
          </div>
        </div>
      </section>

      {/* 네비게이션 탭 */}
      <nav className="teacher-tabs">
        <button className={activeTab === 'feed' ? 'active' : ''} onClick={() => setActiveTab('feed')}>
          💬 실시간 소통 모니터링 ({stats.totalMessages})
        </button>
        <button className={activeTab === 'gift' ? 'active' : ''} onClick={() => setActiveTab('gift')}>
          <Gift size={15} /> 칭찬 선물 & 반 테마 꾸미기
        </button>
        <button className={activeTab === 'safety' ? 'active' : ''} onClick={() => setActiveTab('safety')}>
          🚨 비속어 경고 & 금지어 관리 ({stats.warningCount})
        </button>
        <button className={activeTab === 'roster' ? 'active' : ''} onClick={() => setActiveTab('roster')}>
          👥 학생 번호별 참여 현황 (관심 필요 {stats.lonelyCount})
        </button>
        <button className={activeTab === 'share' ? 'active' : ''} onClick={() => setActiveTab('share')}>
          <KeyRound size={15} /> 학급 코드 화면 공유
        </button>
      </nav>

      {/* 탭 본문 */}
      <main className="teacher-content">
        {/* 1. 실시간 소통 모니터링 */}
        {activeTab === 'feed' && (
          <div className="teacher-two-col">
            <section className="panel-card">
              <div className="panel-head">
                <h3>💌 학생 간 감정 편지 전체 로그</h3>
                <div className="filter-pills">
                  {[
                    ['all', '전체'],
                    ['thanks', '💛 고마움'],
                    ['apology', '🍎 사과'],
                    ['upset', '💧 서운함']
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      className={msgFilter === key ? 'active' : ''}
                      onClick={() => setMsgFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="teacher-msg-list">
                {filteredMessages.length === 0 ? (
                  <div className="empty-state">아직 기록된 감정 편지가 없습니다.</div>
                ) : (
                  filteredMessages.map((m) => (
                    <div key={m.id} className={`teacher-msg-item ${m.hiddenByTeacher ? 'is-hidden' : ''}`}>
                      <div className="tm-top">
                        <span className={`type-pill type-${m.type}`}>
                          {EMOTION_TEMPLATES[m.type]?.label || m.type}
                        </span>
                        <strong>
                          {m.fromNumber}번 → {m.toNumber}번
                        </strong>
                        <span className="tm-visibility">
                          {m.isPublic ? '🌳 나무 공개' : '🔒 1:1 비공개'}
                        </span>
                        {m.status === 'reconciled' && (
                          <span className="reconciled-pill">
                            <CheckCircle2 size={13} /> 화해/답장 완료
                          </span>
                        )}
                        <span className="tm-time">{formatTime(m.createdAt)}</span>
                      </div>
                      {m.tag && <div className="mail-tag">#{m.tag}</div>}
                      <p className="tm-body">{m.content}</p>
                      {m.replyText && (
                        <div className="tm-reply">
                          <strong>↳ {m.toNumber}번 답장:</strong> {m.replyText}
                        </div>
                      )}
                      <div className="tm-actions">
                        <button
                          className="ghost-small-btn"
                          onClick={() => handleToggleHide(m.id, m.hiddenByTeacher)}
                        >
                          {m.hiddenByTeacher ? (
                            <>
                              <Eye size={14} /> 숨김 해제
                            </>
                          ) : (
                            <>
                              <EyeOff size={14} /> 학생 화면에서 숨기기
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="panel-card">
              <div className="panel-head">
                <h3>🟢 실시간 접속 학생 ({data?.onlineNumbers?.length || 0}명)</h3>
              </div>
              <div className="online-roster-chips" style={{ marginBottom: 16 }}>
                {(data?.onlineNumbers || []).length === 0 ? (
                  <span className="muted-text">현재 접속 중인 학생이 없습니다.</span>
                ) : (
                  (data?.onlineNumbers || []).map((num) => {
                    const st = (data?.studentRoster || []).find((s) => s.number === num);
                    return (
                      <span key={num} className="online-student-chip">
                        <strong>{num}번</strong>
                        <em className="chip-sent">💌{st?.sentCount || 0}</em>
                      </span>
                    );
                  })
                )}
              </div>

              <div className="panel-head" style={{ marginTop: 8 }}>
                <h3>💌 최근 보낸 사람 · 항목 요약</h3>
              </div>
              <div className="teacher-chat-list">
                {(data?.messages || []).length === 0 ? (
                  <div className="empty-state">아직 보낸 마음 항목이 없습니다.</div>
                ) : (
                  (data?.messages || []).slice(0, 30).map((m) => (
                    <div key={m.id} className="teacher-chat-row">
                      <span className="chat-num">{m.fromNumber}번</span>
                      <span className="tc-text">
                        <strong>{EMOTION_TEMPLATES[m.type]?.label || m.type}</strong> · #{m.tag || '마음'} → {m.toNumber}번
                      </span>
                      <span className="tm-time">{formatTime(m.createdAt)}</span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* 2. 비속어 경고 & 금지어 관리 */}
        {activeTab === 'safety' && (
          <div className="teacher-two-col">
            <section className="panel-card">
              <div className="panel-head">
                <h3>🚨 비속어 차단 & 경고 발생 기록</h3>
              </div>
              <div className="warning-log-list">
                {(data?.warnings || []).length === 0 ? (
                  <div className="empty-state good">
                    ✨ 지금까지 비속어 차단 경고가 0건이에요! 우리 반이 아주 따뜻하게 소통하고 있습니다.
                  </div>
                ) : (
                  data.warnings.map((w) => (
                    <div key={w.id} className="warning-log-card">
                      <div className="wl-top">
                        <span className="warn-student-badge">{w.studentNumber}번 학생</span>
                        <span className="wl-context">
                          {w.context === 'chat' ? '광장 채팅' : w.context === 'reply' ? '화해 답장' : '감정 편지'}
                        </span>
                        <span className="wl-count">누적 {w.warningCountAfter}회</span>
                        {w.autoMuted && <span className="muted-tag">자동 제한됨</span>}
                        <span className="tm-time">{formatTime(w.createdAt)}</span>
                      </div>
                      <div className="wl-text">
                        <strong>차단된 입력:</strong> {w.originalText}
                      </div>
                      <div className="wl-words">
                        감지된 표현:{' '}
                        {w.matchedWords?.map((mw, i) => (
                          <code key={i}>{mw}</code>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="panel-card">
              <div className="panel-head">
                <h3>🛡️ 학급 맞춤 금지어 설정</h3>
              </div>
              <p className="muted-text" style={{ marginBottom: 14 }}>
                기본 한국어 비속어·욕설·따돌림 필터가 자동 작동 중입니다. 우리 반에서만 쓰이는 별명이나 놀림 표현을 추가로 등록할 수 있습니다.
              </p>

              <form onSubmit={handleAddBadWord} className="badword-form">
                <input
                  type="text"
                  value={newWord}
                  onChange={(e) => setNewWord(e.target.value)}
                  placeholder="추가할 금지어 입력 (예: 특정 놀림말)"
                  maxLength={20}
                />
                <button type="submit" className="primary-btn small">
                  <Plus size={16} /> 추가
                </button>
              </form>

              <div className="badword-chips">
                {(data?.customBadWords || []).length === 0 ? (
                  <span className="muted-text">등록된 학급 맞춤 금지어가 없습니다.</span>
                ) : (
                  data.customBadWords.map((w) => (
                    <span key={w} className="badword-chip">
                      {w}
                      <button onClick={() => handleRemoveBadWord(w)} aria-label={`${w} 삭제`}>
                        <X size={13} />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* 3. 학생 번호별 참여 현황 (소외 케어) */}
        {activeTab === 'roster' && (
          <section className="panel-card">
            <div className="panel-head">
              <h3>👥 학생 번호별 소통 현황 (1번 ~ {data?.studentCount}번)</h3>
              <span className="care-legend">
                <AlertCircle size={15} /> 받은 마음이 0개인 학생은 주황색으로 표시되어 소외를 예방할 수 있어요.
              </span>
            </div>

            <div className="roster-table-wrap">
              <table className="roster-table">
                <thead>
                  <tr>
                    <th>번호</th>
                    <th>상태</th>
                    <th>보낸 마음</th>
                    <th>받은 마음</th>
                    <th>사과/행복 포인트</th>
                    <th>경고 횟수</th>
                    <th>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.studentRoster || []).map((st) => (
                    <tr
                      key={st.number}
                      className={`${st.receivedCount === 0 ? 'needs-care' : ''} ${st.muted ? 'is-muted-row' : ''}`}
                    >
                      <td>
                        <strong>{st.number}번</strong>
                      </td>
                      <td>
                        <span className={`presence-pill ${st.online ? 'online' : ''}`}>
                          {st.online ? '🟢 접속 중' : '⚪ 오프라인'}
                        </span>
                      </td>
                      <td>{st.sentCount}건</td>
                      <td>
                        {st.receivedCount}건
                        {st.receivedCount === 0 && <span className="care-badge">관심 필요</span>}
                      </td>
                      <td>
                        🍎 {st.applePoints} · 💛 {st.happinessPoints}
                      </td>
                      <td>
                        <span className={st.warningCount > 0 ? 'warn-num-red' : ''}>
                          {st.warningCount}회
                        </span>
                        {st.muted && <span className="muted-tag">제한 중</span>}
                      </td>
                      <td>
                        <div className="roster-actions">
                          <button
                            className="ghost-small-btn gift-quick"
                            onClick={() => {
                              setGiftTarget(String(st.number));
                              setActiveTab('gift');
                            }}
                          >
                            <Gift size={14} /> 선물
                          </button>
                          <button
                            className={`ghost-small-btn ${st.muted ? 'unmute' : 'mute'}`}
                            onClick={() => handleToggleMute(st.number, st.muted)}
                          >
                            {st.muted ? (
                              <>
                                <Volume2 size={14} /> 제한 해제
                              </>
                            ) : (
                              <>
                                <VolumeX size={14} /> 채팅 제한
                              </>
                            )}
                          </button>
                          {st.warningCount > 0 && (
                            <button
                              className="ghost-small-btn"
                              onClick={() => handleResetWarnings(st.number)}
                              title="경고 횟수 초기화 및 제한 해제"
                            >
                              <RotateCcw size={14} /> 경고 초기화
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 2.5 칭찬 포인트 선물 & 반별 배경 테마 꾸미기 */}
        {activeTab === 'gift' && (
          <div className="teacher-two-col">
            <section className="panel-card">
              <div className="panel-head">
                <h3>🎁 교사 칭찬 포인트 선물하기</h3>
              </div>
              <p className="muted-text" style={{ marginBottom: 14 }}>
                용기 있게 사과한 학생, 소외되어 관심이 필요한 학생, 또는 학급 전체에게 선생님의 응원 메시지와 보너스 포인트를 선물해 보세요!
              </p>

              <form onSubmit={handleSendGift} className="entry-form">
                <div className="form-row-2">
                  <label className="field">
                    <span>선물 받을 대상</span>
                    <select value={giftTarget} onChange={(e) => setGiftTarget(e.target.value)}>
                      <option value="all">🌟 우리 반 전체 학생 ({data?.studentCount}명)</option>
                      {(data?.studentRoster || []).map((st) => (
                        <option key={st.number} value={String(st.number)}>
                          {st.number}번 학생 {st.receivedCount === 0 ? '(관심 필요 💛)' : ''} {st.online ? '🟢' : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field">
                    <span>포인트 종류 & 보너스</span>
                    <div className="gift-inline-row">
                      <select value={giftType} onChange={(e) => setGiftType(e.target.value)}>
                        <option value="happiness">💛 행복 포인트</option>
                        <option value="apple">🍎 사과 포인트</option>
                      </select>
                      <select value={giftAmount} onChange={(e) => setGiftAmount(Number(e.target.value))}>
                        <option value={10}>+10점</option>
                        <option value={15}>+15점</option>
                        <option value={20}>+20점</option>
                        <option value={30}>+30점</option>
                      </select>
                    </div>
                  </label>
                </div>

                <div className="nvc-templates">
                  <span className="nvc-title">✨ 빠른 칭찬 문구</span>
                  <div className="nvc-chips">
                    {[
                      '용기 내어 마음을 전해줘서 정말 멋져요! 선생님이 응원합니다 🍎',
                      '한 학기 동안 따뜻한 말로 친구들을 웃게 해줘서 고마워요! 💛',
                      '우리 반 모두가 서로 배려하며 멋진 사과나무를 키웠어요! 최고예요 🌟'
                    ].map((preset, idx) => (
                      <button
                        type="button"
                        key={idx}
                        className="nvc-chip"
                        onClick={() => setGiftMessage(preset)}
                      >
                        “{preset}”
                      </button>
                    ))}
                  </div>
                </div>

                <label className="field">
                  <span>선생님의 칭찬 메시지</span>
                  <textarea
                    rows={3}
                    value={giftMessage}
                    onChange={(e) => setGiftMessage(e.target.value)}
                    maxLength={180}
                    required
                  />
                </label>

                <button type="submit" className="primary-btn large" disabled={sendingGift}>
                  {sendingGift ? '선물 보내는 중...' : '🎁 칭찬 포인트 선물 보내기'}
                </button>
              </form>

              <div className="gift-history-box">
                <h4>최근 보낸 칭찬 선물 ({data?.teacherGifts?.length || 0})</h4>
                {(data?.teacherGifts || []).length === 0 ? (
                  <p className="muted-text">아직 보낸 선물이 없습니다.</p>
                ) : (
                  <div className="gift-history-list">
                    {data.teacherGifts.slice(0, 8).map((g) => (
                      <div key={g.id} className="gift-history-item">
                        <div className="gh-top">
                          <strong>{g.targetNumber === 'all' ? '🌟 학급 전체' : `${g.targetNumber}번 학생`}</strong>
                          <span className="reconciled-pill">
                            {g.pointType === 'apple' ? `🍎 +${g.amount}` : `💛 +${g.amount}`}
                          </span>
                          <span className="tm-time">{formatTime(g.createdAt)}</span>
                        </div>
                        <p>{g.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="panel-card">
              <div className="panel-head">
                <h3>
                  <Palette size={18} style={{ verticalAlign: -3, marginRight: 6 }} />
                  우리 반 사과나무 광장 배경 테마
                </h3>
              </div>
              <p className="muted-text" style={{ marginBottom: 14 }}>
                테마를 선택하면 접속 중인 모든 학생의 2D 사과나무 광장 배경과 계절 파티클(벚꽃/단풍/눈송이/반딧불이)이 즉시 바뀝니다!
              </p>

              <div className="theme-picker-grid">
                {Object.values(MAP_THEMES).map((t) => {
                  const isActive = (data?.theme || 'spring') === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`theme-option-card ${isActive ? 'active' : ''}`}
                      onClick={() => handleThemeChange(t.id)}
                    >
                      <div
                        className="theme-preview-swatch"
                        style={{
                          background: `linear-gradient(135deg, ${t.tileA} 0%, ${t.bgColor} 55%, ${t.leafColors[0]} 100%)`
                        }}
                      />
                      <div className="theme-card-meta">
                        <strong>{t.name}</strong>
                        <span>{isActive ? '✅ 현재 적용 중' : '클릭하여 적용'}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="report-export-card">
                <h4>📸 학기말 학급 전체 결과 보고서 저장</h4>
                <p className="muted-text">
                  학급 요약, 학생 번호별 참여 현황, 전체 감정 편지, 선생님 선물, 비속어 경고 기록을 엑셀(.xlsx)·마크다운(.md)·이미지(PNG)·PDF로 즉시 다운로드할 수 있어요.
                </p>
                <div className="export-btn-row">
                  <button
                    type="button"
                    className="primary-btn small excel-primary"
                    onClick={() => {
                      downloadClassReportExcel(data);
                      showTeacherNotice('📊 전체 결과 보고서 엑셀(.xlsx) 파일을 저장했어요!');
                    }}
                  >
                    <FileSpreadsheet size={15} /> 엑셀(.xlsx) 저장
                  </button>
                  <button
                    type="button"
                    className="primary-btn small teacher"
                    onClick={() => {
                      downloadClassReportMarkdown(data);
                      showTeacherNotice('📝 전체 결과 보고서 마크다운(.md) 파일을 저장했어요!');
                    }}
                  >
                    <FileText size={15} /> 마크다운(.md) 저장
                  </button>
                  <button
                    type="button"
                    className="secondary-btn small"
                    onClick={() => {
                      downloadClassReportPng(data);
                      showTeacherNotice('📸 학급 활동 리포트 PNG 이미지를 저장했어요!');
                    }}
                  >
                    <Download size={15} /> 이미지(PNG)
                  </button>
                  <button type="button" className="secondary-btn small" onClick={handlePrintClassPdf}>
                    <Printer size={15} /> PDF / 인쇄
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 4. 학급 코드 칠판/프로젝터 공유 화면 */}
        {activeTab === 'share' && (
          <section className="share-projector-card">
            <div className="share-emoji">🌳🍎💛</div>
            <h2>{data?.name} 입장 안내</h2>
            <p>이름을 쓰지 않고 아래 <strong>학급 코드</strong>와 <strong>자신의 번호</strong>만 입력해 입장해요!</p>
            <div className="projector-code">{code}</div>
            <div className="projector-steps">
              <div>
                <span>1</span>
                <p>AppleTree 사이트에 접속하여 <strong>[학생 입장]</strong> 선택</p>
              </div>
              <div>
                <span>2</span>
                <p>학급 코드 <strong>{code}</strong>와 내 <strong>학생 번호(1~{data?.studentCount}번)</strong> 입력</p>
              </div>
              <div>
                <span>3</span>
                <p>귀여운 캐릭터를 골라 친구들에게 고마움과 사과를 나눠요!</p>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
