import React, { useState } from 'react';
import LandingPage from './components/LandingPage.jsx';
import StudentWorld from './components/StudentWorld.jsx';
import TeacherDashboard from './components/TeacherDashboard.jsx';

export default function App() {
  const [studentSession, setStudentSession] = useState(null);
  const [teacherSession, setTeacherSession] = useState(null);

  if (studentSession) {
    return (
      <StudentWorld
        session={studentSession}
        onExit={() => setStudentSession(null)}
      />
    );
  }

  if (teacherSession) {
    return (
      <TeacherDashboard
        session={teacherSession}
        onExit={() => setTeacherSession(null)}
      />
    );
  }

  return (
    <LandingPage
      onStudentJoined={(session) => setStudentSession(session)}
      onTeacherLoggedIn={(session) => setTeacherSession(session)}
    />
  );
}
