import { useFileDataUrl, DEFAULT_ICON } from "../utils";

export function GroupIcon({ path, name }: { path?: string; name: string }) {
    const { url } = useFileDataUrl(path);
    if (!url) {
        return <div className="group-card-icon-placeholder">{name.charAt(0).toUpperCase()}</div>;
    }
    return <img src={url} alt="" className="group-card-icon" />;
}

export function InstanceIcon({ path }: { path?: string }) {
    const { url } = useFileDataUrl(path);
    return (
        <img
            src={url || DEFAULT_ICON}
            alt="icon"
            className="instance-icon"
            onError={(e) => {
                e.currentTarget.src = DEFAULT_ICON;
            }}
        />
    );
}

export function AccountAvatar({ path }: { path?: string | null }) {
    const { url } = useFileDataUrl(path);
    if (!url) return null;
    return <img src={url} alt="skin" style={{ width: '32px', height: '64px', objectFit: 'cover', background: '#333' }} />;
}