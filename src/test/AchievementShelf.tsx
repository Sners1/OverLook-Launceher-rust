interface Props {
    achievements: { id: string; title: string; description: string; art?: string; icon?: string; custom?: boolean }[];
    unlocked: Record<string, number>;
}

const TIER_BY_INDEX = ["common", "common", "rare", "rare", "common", "legendary"];

export function AchievementShelf({ achievements, unlocked }: Props) {
    const items = achievements.slice(0, 6);
    if (items.length === 0) return null;
    const step = 360 / items.length;

    return (
        <div className="shelf-scene">
            <div className="shelf">
                {items.map((item, index) => {
                    const isUnlocked = !!unlocked[item.id];
                    const tier = TIER_BY_INDEX[index % TIER_BY_INDEX.length];
                    return (
                        <div
                            key={item.id}
                            className={`shelf-face ${tier} ${isUnlocked ? "unlocked" : "locked"}`}
                            style={{ transform: `rotateY(${index * step}deg) translateZ(190px)` }}
                        >
                            <div className="shelf-art">
                                {item.art ? <img src={item.art} alt="" /> : <span>{item.icon || "🏆"}</span>}
                            </div>
                            <b>{item.title}</b>
                            <span>{item.description}</span>
                            <i className="shelf-badge">{isUnlocked ? "получено" : "закрыто"}</i>
                        </div>
                    );
                })}
            </div>
            <div className="shelf-floor" />
        </div>
    );
}

export default AchievementShelf;
