window.sharedPollingState = {
  currentPoll: null,
  responses: [],
  participants: [],
  pollHistory: [],
  kickedOutUsers: []
};

class LivePollingSystem {
  constructor() {
    this.state = {
      userRole: null,
      userName: '',
      currentPoll: null,
      responses: [],
      participants: [],
      pollHistory: [],
      isTimerActive: false,
      timer: 0,
      selectedAnswer: null,
      hasAnswered: false,
      isKickedOut: false,
      currentScreen: 'welcome',
      selectedRole: null
    };
    
    this.timerInterval = null;
    this.updateInterval = null;
    this.init();
  }

  init() {
    this.loadSharedState();
    this.render();
    this.startRealTimeSync();
    this.setupStorageListener();
  }

  loadSharedState() {
    const savedState = localStorage.getItem('sharedPollingState');
    if (savedState) {
      try {
        window.sharedPollingState = { ...window.sharedPollingState, ...JSON.parse(savedState) };
      } catch (e) {
        console.error('Error loading shared state:', e);
      }
    }
    
    const userState = localStorage.getItem('userState');
    if (userState) {
      try {
        const parsedUserState = JSON.parse(userState);
        this.state = { ...this.state, ...parsedUserState };
        if (this.state.currentScreen !== 'welcome' && this.state.userRole) {
          this.render();
          return;
        }
      } catch (e) {
        console.error('Error loading user state:', e);
      }
    }
  }

  saveSharedState() {
    localStorage.setItem('sharedPollingState', JSON.stringify(window.sharedPollingState));
    window.dispatchEvent(new CustomEvent('pollingStateUpdate', { 
      detail: window.sharedPollingState 
    }));
  }

  saveUserState() {
    localStorage.setItem('userState', JSON.stringify(this.state));
  }

  setupStorageListener() {
    window.addEventListener('storage', (e) => {
      if (e.key === 'sharedPollingState') {
        this.handleSharedStateUpdate();
      }
    });
    
    window.addEventListener('pollingStateUpdate', () => {
      this.handleSharedStateUpdate();
    });
  }

  startRealTimeSync() {
    this.updateInterval = setInterval(() => {
      this.handleSharedStateUpdate();
    }, 1000);
  }

  handleSharedStateUpdate() {
    const savedState = localStorage.getItem('sharedPollingState');
    if (savedState) {
      try {
        const newSharedState = JSON.parse(savedState);
        window.sharedPollingState = newSharedState;
        
        if (this.state.userRole === 'student') {
          if (newSharedState.kickedOutUsers && newSharedState.kickedOutUsers.includes(this.state.userName)) {
            this.state.isKickedOut = true;
            this.state.currentScreen = 'kicked-out';
            this.render();
            return;
          }
          
          if (newSharedState.currentPoll && newSharedState.currentPoll.isActive && 
              this.state.currentScreen === 'waiting') {
            this.state.currentPoll = newSharedState.currentPoll;
            this.state.responses = newSharedState.responses || [];
            this.state.currentScreen = 'question-display';
            this.state.hasAnswered = this.checkIfUserAnswered();
            this.startTimer(this.state.currentPoll.timer || 60);
            this.render();
          }
        }
        
        if (this.state.userRole === 'teacher') {
          this.state.participants = newSharedState.participants || [];
          this.state.responses = newSharedState.responses || [];
          if (this.state.currentScreen === 'teacher-results') {
            this.render();
          }
        }
      } catch (e) {
        console.error('Error handling shared state update:', e);
      }
    }
  }

  startTimer(seconds) {
    this.state.timer = seconds;
    this.state.isTimerActive = true;
    
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
    }
    
    this.timerInterval = setInterval(() => {
      this.state.timer--;
      this.updateTimerDisplay();
      
      if (this.state.timer <= 0) {
        this.stopTimer();
        if (this.state.currentPoll) {
          this.state.currentPoll.isActive = false;
          window.sharedPollingState.currentPoll = this.state.currentPoll;
          this.saveSharedState();
          this.state.currentScreen = 'results';
          this.render();
        }
      }
    }, 1000);
  }

  stopTimer() {
    this.state.isTimerActive = false;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  updateTimerDisplay() {
    const timerElement = document.querySelector('.timer-circle');
    if (timerElement) {
      const minutes = Math.floor(this.state.timer / 60);
      const seconds = this.state.timer % 60;
      timerElement.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
  }

  checkIfUserAnswered() {
    return window.sharedPollingState.responses.some(response => response.studentName === this.state.userName);
  }

  handleRoleSelection(role) {
    this.state.selectedRole = role;
    this.updateRoleSelection();
  }

  handleContinue() {
    if (this.state.selectedRole) {
      this.state.userRole = this.state.selectedRole;
      
      if (this.state.selectedRole === 'student') {
        this.state.currentScreen = 'student-name';
      } else {
        this.state.currentScreen = 'teacher-create';
      }
      
      this.saveUserState();
      this.render();
    }
  }

  updateRoleSelection() {
    setTimeout(() => {
      const roleCards = document.querySelectorAll('.role-card');
      const continueBtn = document.getElementById('continueBtn');
      
      roleCards.forEach(card => {
        if (card.dataset.role === this.state.selectedRole) {
          card.style.borderColor = '#7765DA';
          card.style.backgroundColor = 'rgba(119, 101, 218, 0.05)';
          card.style.transform = 'translateY(-4px)';
        } else {
          card.style.borderColor = '#F2F2F2';
          card.style.backgroundColor = '#FFFFFF';
          card.style.transform = 'translateY(0)';
        }
      });
      
      if (continueBtn) {
        continueBtn.disabled = !this.state.selectedRole;
      }
    }, 0);
  }

  handleStudentNameSubmit(name) {
    this.state.userName = name.trim();
    
    if (!window.sharedPollingState.participants.includes(name.trim())) {
      window.sharedPollingState.participants.push(name.trim());
      this.saveSharedState();
    }
    
    this.state.participants = window.sharedPollingState.participants;
    this.state.currentScreen = 'waiting';
    this.saveUserState();
    this.render();
  }

  handleQuestionSubmit(question, options) {
    const filteredOptions = options.filter(opt => opt.trim() !== '');
    
    if (question.trim() && filteredOptions.length >= 2) {
      const newPoll = {
        id: `poll_${Date.now()}`,
        question: question.trim(),
        options: filteredOptions,
        isActive: true,
        timer: 60,
        startTime: Date.now()
      };
      
      window.sharedPollingState.currentPoll = newPoll;
      window.sharedPollingState.responses = [];
      this.saveSharedState();
      
      this.state.currentPoll = newPoll;
      this.state.responses = [];
      this.state.currentScreen = 'teacher-results';
      this.startTimer(60);
      this.saveUserState();
      this.render();
    }
  }

  handleAnswerSelection(answerIndex) {
    if (!this.state.hasAnswered && this.state.currentPoll?.isActive) {
      this.state.selectedAnswer = answerIndex;
      this.updateAnswerSelection();
    }
  }

  updateAnswerSelection() {
    setTimeout(() => {
      const answerOptions = document.querySelectorAll('.answer-option');
      answerOptions.forEach((option, index) => {
        if (index === this.state.selectedAnswer) {
          option.classList.add('selected');
        } else {
          option.classList.remove('selected');
        }
      });
      
      const submitBtn = document.getElementById('submitBtn');
      if (submitBtn) {
        submitBtn.disabled = this.state.selectedAnswer === null || this.state.hasAnswered;
      }
    }, 0);
  }

  handleAnswerSubmit() {
    if (this.state.selectedAnswer !== null && !this.state.hasAnswered) {
      const newResponse = {
        studentName: this.state.userName,
        answer: this.state.selectedAnswer,
        timestamp: Date.now()
      };
      
      window.sharedPollingState.responses.push(newResponse);
      this.saveSharedState();
      
      this.state.responses = window.sharedPollingState.responses;
      this.state.hasAnswered = true;
      this.state.currentScreen = 'results';
      this.saveUserState();
      this.render();
    }
  }

  handleKickOut(studentName) {
    window.sharedPollingState.participants = window.sharedPollingState.participants.filter(p => p !== studentName);
    window.sharedPollingState.responses = window.sharedPollingState.responses.filter(r => r.studentName !== studentName);
    
    if (!window.sharedPollingState.kickedOutUsers) {
      window.sharedPollingState.kickedOutUsers = [];
    }
    window.sharedPollingState.kickedOutUsers.push(studentName);
    
    this.saveSharedState();
    
    this.state.participants = window.sharedPollingState.participants;
    this.state.responses = window.sharedPollingState.responses;
    this.render();
  }

  handleNewQuestion() {
    window.sharedPollingState.currentPoll = null;
    window.sharedPollingState.responses = [];
    this.saveSharedState();
    
    this.state.currentPoll = null;
    this.state.responses = [];
    this.state.selectedAnswer = null;
    this.state.hasAnswered = false;
    this.state.currentScreen = 'teacher-create';
    this.stopTimer();
    this.saveUserState();
    this.render();
  }

  resetApp() {
    localStorage.removeItem('sharedPollingState');
    localStorage.removeItem('userState');
    window.sharedPollingState = {
      currentPoll: null,
      responses: [],
      participants: [],
      pollHistory: [],
      kickedOutUsers: []
    };
    
    this.state = {
      userRole: null,
      userName: '',
      currentPoll: null,
      responses: [],
      participants: [],
      pollHistory: [],
      isTimerActive: false,
      timer: 0,
      selectedAnswer: null,
      hasAnswered: false,
      isKickedOut: false,
      currentScreen: 'welcome',
      selectedRole: null
    };
    this.stopTimer();
    this.render();
  }

  render() {
    const app = document.getElementById('app');
    
    if (this.state.isKickedOut) {
      app.innerHTML = this.renderKickedOut();
      this.attachEventListeners();
      return;
    }
    
    switch (this.state.currentScreen) {
      case 'welcome':
        app.innerHTML = this.renderWelcome();
        break;
      case 'student-name':
        app.innerHTML = this.renderStudentName();
        break;
      case 'teacher-create':
        app.innerHTML = this.renderTeacherCreate();
        break;
      case 'waiting':
        app.innerHTML = this.renderWaiting();
        break;
      case 'question-display':
        app.innerHTML = this.renderQuestionDisplay();
        break;
      case 'results':
        app.innerHTML = this.renderResults();
        break;
      case 'teacher-results':
        app.innerHTML = this.renderTeacherResults();
        break;
      default:
        app.innerHTML = this.renderWelcome();
    }
    
    this.attachEventListeners();
  }

  renderWelcome() {
    return `
      <div class="welcome-screen">
        <div class="welcome-badge">Welcome</div>
        <h1 class="welcome-title">Welcome to the Live Polling System</h1>
        <p class="welcome-subtitle">Choose your role to get started with interactive polling</p>
        
        <div class="role-cards">
          <div class="role-card" data-role="student">
            <h3>I'm a Student</h3>
            <p>Join polling sessions and answer questions in real-time</p>
          </div>
          <div class="role-card" data-role="teacher">
            <h3>I'm a Teacher</h3>
            <p>Create polls, manage participants, and view live results</p>
          </div>
        </div>
        
        <button class="continue-btn" id="continueBtn" disabled>Continue</button>
      </div>
    `;
  }

  renderStudentName() {
    return `
      <div class="student-screen">
        <div class="student-badge">Students</div>
        <h1 class="screen-title">Let's Get Started</h1>
        <p class="screen-subtitle">Enter your name to join the polling session</p>
        
        <form id="nameForm">
          <div class="input-section">
            <label class="input-label">Enter your Name</label>
            <input type="text" class="name-input" placeholder="Rahul Bajaj" required>
          </div>
          <button type="submit" class="continue-btn">Continue</button>
        </form>
        
        <button class="continue-btn" onclick="pollingSystem.resetApp()" style="background: #6E6E6E; margin-top: 20px;">Back to Role Selection</button>
      </div>
    `;
  }

  renderTeacherCreate() {
    return `
      <div class="teacher-screen">
        <div class="teacher-badge">Teachers</div>
        <h1 class="screen-title">Let's Get Started</h1>
        <p class="screen-subtitle">Create engaging polls for your students</p>
        
        <form id="questionForm">
          <div class="question-section">
            <div class="question-header">
              <label class="input-label">Enter your question</label>
              <span class="char-counter">0/500</span>
            </div>
            <textarea class="question-textarea" placeholder="Which planet is known as the Red Planet?" maxlength="500" required></textarea>
          </div>
          
          <div class="options-section">
            <div class="options-header">
              <label class="input-label">Edit Options</label>
              <div class="toggle-switch">
                <span>Is it Correct?</span>
                <input type="checkbox" id="correctToggle">
              </div>
            </div>
            
            <div class="options-list">
              <div class="option-item">
                <div class="option-bullet"></div>
                <input type="text" class="option-input" placeholder="Mars" required>
              </div>
              <div class="option-item">
                <div class="option-bullet"></div>
                <input type="text" class="option-input" placeholder="Venus" required>
              </div>
              <div class="option-item">
                <div class="option-bullet"></div>
                <input type="text" class="option-input" placeholder="Jupiter">
              </div>
              <div class="option-item">
                <div class="option-bullet"></div>
                <input type="text" class="option-input" placeholder="Saturn">
              </div>
            </div>
          </div>
          
          <button type="submit" class="ask-question-btn">Ask Question</button>
        </form>
        
        <button class="continue-btn" onclick="pollingSystem.resetApp()" style="background: #6E6E6E; margin-top: 20px;">Back to Role Selection</button>
      </div>
    `;
  }

  renderWaiting() {
    return `
      <div class="student-screen">
        <div class="student-badge">Students</div>
        <h1 class="screen-title">Welcome, ${this.state.userName}!</h1>
        <div class="wait-message">
          <p>Wait for the teacher to ask a new question</p>
        </div>
        <button class="continue-btn" onclick="pollingSystem.resetApp()" style="background: #6E6E6E; margin-top: 20px;">Leave Session</button>
      </div>
    `;
  }

  renderQuestionDisplay() {
    if (!this.state.currentPoll) return this.renderWaiting();

    return `
      <div class="question-display">
        <div class="question-header-display">
          <h2 class="question-number">Question 1</h2>
          <div class="timer-circle">${this.formatTime(this.state.timer)}</div>
        </div>
        
        <div class="question-bar">
          ${this.state.currentPoll.question}
        </div>
        
        <div class="answer-options-grid">
          ${this.state.currentPoll.options.map((option, index) => `
            <div class="answer-option ${this.state.selectedAnswer === index ? 'selected' : ''}" data-answer="${index}">
              <div class="answer-bullet"></div>
              <span class="answer-text">${option}</span>
            </div>
          `).join('')}
        </div>
        
        <button class="submit-btn" id="submitBtn" ${this.state.selectedAnswer === null || this.state.hasAnswered ? 'disabled' : ''}>
          ${this.state.hasAnswered ? 'Answer Submitted' : 'Submit'}
        </button>
      </div>
    `;
  }

  renderResults() {
    if (!this.state.currentPoll) return this.renderWaiting();

    const results = this.calculateResults();
    
    return `
      <div class="results-display">
        <div class="question-header-display">
          <h2 class="question-number">Question 1</h2>
        </div>
        
        <div class="question-bar">
          ${this.state.currentPoll.question}
        </div>
        
        <div class="results-bars">
          ${results.map((result, index) => `
            <div class="result-bar">
              <div class="result-bullet"></div>
              <div class="result-content">
                <div class="result-label">${this.state.currentPoll.options[index]}</div>
                <div class="result-progress">
                  <div class="result-fill" style="width: ${result.percentage}%"></div>
                </div>
                <div class="result-percentage">${result.percentage}%</div>
              </div>
            </div>
          `).join('')}
        </div>
        
        ${this.state.userRole === 'student' ? `
          <div class="wait-message">
            Wait for the teacher to ask a new question
          </div>
        ` : ''}
        
        <button class="continue-btn" onclick="pollingSystem.resetApp()" style="background: #6E6E6E; margin-top: 20px;">Leave Session</button>
      </div>
    `;
  }

  renderTeacherResults() {
    if (!this.state.currentPoll) return this.renderTeacherCreate();

    const results = this.calculateResults();
    
    return `
      <div class="results-display">
        <div class="results-content">
          <div class="results-main">
            <div class="question-header-display">
              <h2 class="question-number">Question 1</h2>
            </div>
            
            <div class="question-bar">
              ${this.state.currentPoll.question}
            </div>
            
            <div class="results-bars">
              ${results.map((result, index) => `
                <div class="result-bar">
                  <div class="result-bullet"></div>
                  <div class="result-content">
                    <div class="result-label">${this.state.currentPoll.options[index]}</div>
                    <div class="result-progress">
                      <div class="result-fill" style="width: ${result.percentage}%"></div>
                    </div>
                    <div class="result-percentage">${result.percentage}%</div>
                  </div>
                </div>
              `).join('')}
            </div>
            
            <button class="new-question-btn" onclick="pollingSystem.handleNewQuestion()">Ask a new question</button>
          </div>
          
          <div class="results-sidebar">
            <div class="participants-panel">
              <div class="panel-tabs">
                <button class="panel-tab">Chat</button>
                <button class="panel-tab active">Participants</button>
              </div>
              <div class="panel-content">
                ${window.sharedPollingState.participants.map(participant => `
                  <div class="participant-item">
                    <span class="participant-name">${participant}</span>
                    <button class="kick-out-btn" onclick="pollingSystem.handleKickOut('${participant}')">Kick out</button>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
        
        <button class="continue-btn" onclick="pollingSystem.resetApp()" style="background: #6E6E6E; margin-top: 20px;">End Session</button>
      </div>
    `;
  }

  renderKickedOut() {
    return `
      <div class="kicked-out-screen">
        <div class="student-badge">Student</div>
        <h1 class="kicked-out-message">You've been Kicked out!</h1>
        <p class="kicked-out-subtitle">The teacher has removed you from this polling session</p>
        <button class="continue-btn" onclick="pollingSystem.resetApp()" style="margin-top: 40px;">Join New Session</button>
      </div>
    `;
  }

  calculateResults() {
    const totalResponses = window.sharedPollingState.responses.length;
    
    return this.state.currentPoll.options.map((option, index) => {
      const votes = window.sharedPollingState.responses.filter(r => r.answer === index).length;
      const percentage = totalResponses > 0 ? Math.round((votes / totalResponses) * 100) : 0;
      
      return {
        option,
        votes,
        percentage
      };
    });
  }

  formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  attachEventListeners() {
    const roleCards = document.querySelectorAll('.role-card');
    const continueBtn = document.getElementById('continueBtn');

    roleCards.forEach(card => {
      card.addEventListener('click', (e) => {
        e.preventDefault();
        this.handleRoleSelection(card.dataset.role);
      });
    });

    if (continueBtn) {
      continueBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.handleContinue();
      });
    }

    const nameForm = document.getElementById('nameForm');
    if (nameForm) {
      nameForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const nameInput = nameForm.querySelector('.name-input');
        if (nameInput.value.trim()) {
          this.handleStudentNameSubmit(nameInput.value);
        }
      });
    }

    const questionForm = document.getElementById('questionForm');
    if (questionForm) {
      const textarea = questionForm.querySelector('.question-textarea');
      const charCounter = questionForm.querySelector('.char-counter');
      
      if (textarea && charCounter) {
        textarea.addEventListener('input', () => {
          charCounter.textContent = `${textarea.value.length}/500`;
        });
      }
      
      questionForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const question = textarea.value;
        const optionInputs = questionForm.querySelectorAll('.option-input');
        const options = Array.from(optionInputs).map(input => input.value);
        
        this.handleQuestionSubmit(question, options);
      });
    }

    const answerOptions = document.querySelectorAll('.answer-option');
    answerOptions.forEach(option => {
      option.addEventListener('click', (e) => {
        e.preventDefault();
        const answerIndex = parseInt(option.dataset.answer);
        this.handleAnswerSelection(answerIndex);
      });
    });

    const submitBtn = document.getElementById('submitBtn');
    if (submitBtn) {
      submitBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.handleAnswerSubmit();
      });
    }
  }
}

const pollingSystem = new LivePollingSystem();