package at.siegele.ballistik;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** Meldet, ob WLAN oder Mobilfunk da ist. navigator.onLine zählt ein VPN (z. B. Tailscale) auch im Flugmodus als Netz. */
@CapacitorPlugin(name = "NetworkStatus")
public class NetworkStatusPlugin extends Plugin {

    private final Set<Network> networks = ConcurrentHashMap.newKeySet();
    private ConnectivityManager manager;

    private final ConnectivityManager.NetworkCallback callback = new ConnectivityManager.NetworkCallback() {
        @Override
        public void onAvailable(Network network) {
            networks.add(network);
            notifyListeners("change", status());
        }

        @Override
        public void onLost(Network network) {
            networks.remove(network);
            notifyListeners("change", status());
        }
    };

    @Override
    public void load() {
        manager = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        // Die Vorgaben des Builders verlangen Internetzugang und schließen VPNs aus, die auch ohne Netz verbunden bleiben.
        manager.registerNetworkCallback(new NetworkRequest.Builder().addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build(), callback);
    }

    @Override
    protected void handleOnDestroy() {
        manager.unregisterNetworkCallback(callback);
    }

    @PluginMethod
    public void get(PluginCall call) {
        call.resolve(status());
    }

    private JSObject status() {
        return new JSObject().put("online", !networks.isEmpty());
    }
}
