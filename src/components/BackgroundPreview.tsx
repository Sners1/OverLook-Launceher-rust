import { useFileDataUrl } from "../utils";

interface Props {
    path: string;
    scale: number;
    posX: number;
    posY: number;
}

export function BackgroundPreview({ path, scale, posX, posY }: Props) {
    const { url } = useFileDataUrl(path);
    const isVideo = /\.(mp4|webm|ogg)$/i.test(path);

    return (
        <div
            className="bg-preview-container"
            style={{
                height: '300px',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                backgroundColor: '#000',
                overflow: 'hidden',
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            {isVideo ? (
                url ? (
                    <video
                        src={url}
                        autoPlay
                        loop
                        muted
                        playsInline
                        style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            objectPosition: `${posX}% ${posY}%`,
                            transform: `scale(${scale / 100})`,
                        }}
                    />
                ) : null
            ) : url ? (
                <div
                    style={{
                        width: '100%',
                        height: '100%',
                        backgroundImage: `url(${url})`,
                        backgroundSize: `${scale}%`,
                        backgroundPosition: `${posX}% ${posY}%`,
                        backgroundRepeat: 'no-repeat',
                    }}
                />
            ) : null}
        </div>
    );
}
