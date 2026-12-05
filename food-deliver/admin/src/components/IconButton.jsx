const paths = {
    edit: 'm16 4 4 4M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1 1-5Z',
    delete: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
    lock: 'M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM12 15v3',
    unlock: 'M7 10V7a5 5 0 0 1 9.6-2M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM12 15v3',
}

export default function IconButton({ icon, label, title = label, ...props }) {
    return <button type="button" className={`icon-button ${icon === 'delete' ? 'button-danger' : ''}`}
        aria-label={label} title={title} {...props}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[icon]} /></svg>
    </button>
}
