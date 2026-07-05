import { auth, db } from './firebase-config.js';
import { 
    createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { ref, set } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

const DOM = {
    authForm: document.getElementById('authForm'),
    authTitle: document.getElementById('authTitle'),
    authSubmitBtn: document.getElementById('authSubmitBtn'),
    toggleAuth: document.getElementById('toggleAuth'),
    preToggleText: document.getElementById('preToggleText'),
    emailInput: document.getElementById('authEmail'),
    passwordInput: document.getElementById('authPassword'),
    toast: document.getElementById('toast')
};

let isLoginMode = true;

const savedTheme = localStorage.getItem('theme') || 'dark-mode';
document.body.className = savedTheme;

const showToast = (msg, isError = false) => {
    DOM.toast.textContent = msg;
    DOM.toast.style.background = isError ? "var(--danger)" : "var(--primary)";
    DOM.toast.classList.remove('hidden');
    setTimeout(() => DOM.toast.classList.add('hidden'), 3500);
};

// Automatic routing if the user is already signed in
onAuthStateChanged(auth, (user) => {
    if (user) {
        window.location.href = 'index.html';
    }
});

DOM.toggleAuth.addEventListener('click', () => {
    isLoginMode = !isLoginMode;
    DOM.authTitle.textContent = isLoginMode ? 'Welcome Back' : 'Create Account';
    DOM.authSubmitBtn.textContent = isLoginMode ? 'Login' : 'Register';
    DOM.preToggleText.textContent = isLoginMode ? "Don't have an account?" : "Already have an account?";
    DOM.toggleAuth.textContent = isLoginMode ? "Register" : "Login";
});

DOM.authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = DOM.emailInput.value.trim();
    const password = DOM.passwordInput.value.trim();
    
    const originalBtnText = DOM.authSubmitBtn.textContent;
    DOM.authSubmitBtn.textContent = "Please wait...";
    DOM.authSubmitBtn.disabled = true;

    try {
        await setPersistence(auth, browserLocalPersistence);
        
        if (isLoginMode) {
            await signInWithEmailAndPassword(auth, email, password);
            showToast("Logged in successfully! Redirecting...");
        } else {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            // Save active users in Database for Admin statistics
            await set(ref(db, `users/${userCredential.user.uid}`), {
                email: userCredential.user.email,
                createdAt: Date.now()
            });
            showToast("Account created successfully! Redirecting...");
        }
        
        setTimeout(() => { window.location.href = 'index.html'; }, 1200);

    } catch (error) { 
        let errorMessage = "An error occurred.";
        if(error.code === 'auth/email-already-in-use') errorMessage = "Email already in use.";
        else if(error.code === 'auth/invalid-credential') errorMessage = "Invalid email or password.";
        else if(error.code === 'auth/weak-password') errorMessage = "Password should be at least 6 characters.";
        else errorMessage = error.message;

        showToast(errorMessage, true); 
        DOM.authSubmitBtn.textContent = originalBtnText;
        DOM.authSubmitBtn.disabled = false;
    }
});