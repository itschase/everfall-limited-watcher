using System;

internal sealed class RuntimeRecovery {
    readonly int[] delays = { 5000, 15000, 45000 };
    int restartCount, discordDrops, websiteFailures;
    bool childFault, discordFault, websiteFault, shown;
    long connectedAt = -1;

    // A quickly flapping child cannot replenish the restart budget just by emitting READY.
    internal int? ChildStopped(bool terminal,long now,out bool reveal) {
        if(connectedAt>=0 && now-connectedAt>=60000)restartCount=0;
        connectedAt=-1;
        childFault=true;
        int? delay = terminal || restartCount>=delays.Length ? (int?)null : delays[restartCount++];
        reveal = (terminal || restartCount >= 2) && Reveal();
        return delay;
    }
    internal bool DiscordRetrying() {
        connectedAt=-1;
        if(++discordDrops<3)return false;
        discordFault=true;
        return Reveal();
    }
    internal void DiscordConnected(long now) {
        if(connectedAt<0)connectedAt=now;
        childFault=discordFault=false;
        discordDrops=0;
        ClearWhenHealthy();
    }
    internal bool WebsiteFailed(bool definite) {
        if(!definite && ++websiteFailures<2)return false;
        websiteFault=true;
        return Reveal();
    }
    internal void WebsiteRead() {
        websiteFault=false;
        websiteFailures=0;
        ClearWhenHealthy();
    }
    bool Reveal() {
        if(shown)return false;
        shown=true;
        return true;
    }
    void ClearWhenHealthy() {
        if(!childFault&&!discordFault&&!websiteFault)shown=false;
    }
}
