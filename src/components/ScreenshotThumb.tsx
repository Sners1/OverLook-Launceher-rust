import { useFileDataUrl } from "../utils";

interface ThumbProps {
    absPath: string;
    filename: string;
    onClick: () => void;
    onContextMenu: (e: React.MouseEvent) => void;
}

export function ScreenshotThumb({ absPath, filename, onClick, onContextMenu }: ThumbProps) {
    const { url } = useFileDataUrl(`${absPath}/screenshots/${filename}`);
    return (
        <div className="screenshot-thumb" onClick={onClick} onContextMenu={onContextMenu}>
            {url ? <img src={url} alt="" /> : <div style={{ opacity: 0.5, fontSize: '0.75rem', padding: 8 }}>...</div>}
        </div>
    );
}

export function ScreenshotViewerImage({ absPath, filename }: { absPath: string; filename: string }) {
    const { url } = useFileDataUrl(`${absPath}/screenshots/${filename}`);
    if (!url) return null;
    return <img src={url} alt="" />;
}