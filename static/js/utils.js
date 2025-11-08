/**
 * Performance Utilities
 * Throttling, Debouncing, RAF helpers
 */

// ⚡ Throttle: En fazla X ms'de bir çalışır
function throttle(func, delay) {
    let lastCall = 0;
    return function(...args) {
        const now = Date.now();
        if (now - lastCall >= delay) {
            lastCall = now;
            return func.apply(this, args);
        }
    };
}

// ⚡ Debounce: Son çağrıdan X ms sonra çalışır
function debounce(func, delay) {
    let timeoutId;
    return function(...args) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => func.apply(this, args), delay);
    };
}

// ⚡ RAF Throttle: Animasyon frame'ine senkronize
function rafThrottle(func) {
    let rafId = null;
    return function(...args) {
        if (rafId === null) {
            rafId = requestAnimationFrame(() => {
                func.apply(this, args);
                rafId = null;
            });
        }
    };
}

// ⚡ Batch DOM Updates: DOM manipülasyonlarını grupla
function batchDOMUpdate(callback) {
    requestAnimationFrame(() => {
        callback();
    });
}

// ⚡ Lazy Load: Görünüme gelince yükle
class LazyLoader {
    constructor(selector, callback, options = {}) {
        this.elements = document.querySelectorAll(selector);
        this.callback = callback;
        this.observer = new IntersectionObserver(
            this.handleIntersect.bind(this),
            {
                root: options.root || null,
                rootMargin: options.rootMargin || '50px',
                threshold: options.threshold || 0.1
            }
        );
        
        this.elements.forEach(el => this.observer.observe(el));
    }
    
    handleIntersect(entries) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                this.callback(entry.target);
                this.observer.unobserve(entry.target);
            }
        });
    }
    
    disconnect() {
        this.observer.disconnect();
    }
}

// ⚡ Memory-efficient Array Operations
function chunkedProcess(array, chunkSize, processFunc, callback) {
    let index = 0;
    
    function processChunk() {
        const chunk = array.slice(index, index + chunkSize);
        if (chunk.length === 0) {
            if (callback) callback();
            return;
        }
        
        processFunc(chunk);
        index += chunkSize;
        
        requestAnimationFrame(processChunk);
    }
    
    processChunk();
}

// ⚡ Performance Monitor
class PerformanceMonitor {
    constructor() {
        this.marks = new Map();
    }
    
    start(name) {
        this.marks.set(name, performance.now());
    }
    
    end(name, log = true) {
        const start = this.marks.get(name);
        if (!start) {
            console.warn(`No mark found for: ${name}`);
            return null;
        }
        
        const duration = performance.now() - start;
        this.marks.delete(name);
        
        if (log) {
            console.log(`⏱️ ${name}: ${duration.toFixed(2)}ms`);
        }
        
        return duration;
    }
}

// Export for use
if (typeof window !== 'undefined') {
    window.throttle = throttle;
    window.debounce = debounce;
    window.rafThrottle = rafThrottle;
    window.batchDOMUpdate = batchDOMUpdate;
    window.LazyLoader = LazyLoader;
    window.chunkedProcess = chunkedProcess;
    window.PerformanceMonitor = PerformanceMonitor;
}


