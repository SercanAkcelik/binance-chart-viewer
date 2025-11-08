/**
 * SSL Hybrid Signal Display (Display-only)
 * Shows the latest signal on the UI without sending anything to a bot.
 */

// Global variables for signal display
let currentSignal = null;
let lastSignalTime = 0;

// Clean and normalize signal value for display
function cleanSignal(signal) {
    if (!signal) return 'NONE';
    return String(signal).replace(/[▼▲]/g, '').trim().toUpperCase();
}

// Function to update the signal display on the chart
function updateSignalDisplay(signal, time) {
    const sslSignalBox = document.getElementById('sslSignalBox');
    const sslSignalText = document.getElementById('sslSignalText');
    const sslSignalTime = document.getElementById('sslSignalTime');

    if (sslSignalBox && sslSignalText && sslSignalTime) {
        if (signal && signal !== 'NONE') {
            sslSignalBox.style.display = 'block';
            sslSignalText.innerHTML = signal;
            sslSignalText.style.color = signal === 'BUY' ? '#4CAF50' : '#F44336';
            sslSignalTime.innerText = time ? new Date(time).toLocaleTimeString() : new Date().toLocaleTimeString();
            console.log(`📊 SSL Hybrid Sinyal: ${signal} @ ${sslSignalTime.innerText}`);
        } else {
            sslSignalBox.style.display = 'none';
            sslSignalText.innerHTML = '--';
            sslSignalTime.innerText = '--';
        }
    }
}

// No bot status UI; display-only mode.

// Exported function to be called by indicator-manager.js or realtime_chart.js
window.displaySignal = function(signal, symbol, price) {
    const now = Date.now();
    const cleanedSignal = cleanSignal(signal);

    // Only update if signal is different or 2 seconds passed since last update
    if (cleanedSignal !== currentSignal || (now - lastSignalTime > 2000 && cleanedSignal !== 'NONE')) {
        currentSignal = cleanedSignal;
        lastSignalTime = now;
        updateSignalDisplay(currentSignal, now);
    }
};

// No initialization needed for display-only mode.