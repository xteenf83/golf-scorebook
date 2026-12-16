// Firebase 라이브러리를 불러와 다른 js 파일들이 쓸 수 있게 전역(window)에 올려 둔다
import { firebaseConfig } from "../firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js";
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, deleteUser } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, query, where, doc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, getDocsFromServer, writeBatch, onSnapshot, deleteField } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";
Object.assign(window,{ firebaseConfig, initializeApp, getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, deleteUser,
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, query, where, doc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, getDocsFromServer, writeBatch, onSnapshot, deleteField });
