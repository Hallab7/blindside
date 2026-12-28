package football.blindside.android

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.google.android.gms.tasks.Tasks
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.ZoneId
import java.util.concurrent.TimeUnit

class RemoteReminderService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        val session = DeviceVault(this).load()?.optString("token") ?: return
        val api = SessionService()
        runCatching {
            runBlocking {
                val settings = JSONObject(api.request("reminders",token=session)).optJSONObject("device")
                if (settings?.optString("channel") == "fcm" && settings.optBoolean("active")) {
                    settings.put("target",JSONObject().put("token",token))
                    api.request("reminders","POST",session,jsonBody(settings.toString()))
                }
            }
        }
    }
    override fun onMessageReceived(message: RemoteMessage) {
        if (DeviceVault(this).load() == null) return
        val manager = getSystemService(NotificationManager::class.java)
        if (!manager.areNotificationsEnabled()) return
        manager.createNotificationChannel(NotificationChannel("reminders","Training updates",NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(this,0,Intent(this,MainActivity::class.java),PendingIntent.FLAG_IMMUTABLE)
        manager.notify(102,Notification.Builder(this,"reminders").setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Blindside").setContentText("A practice update is ready.").setContentIntent(open).setAutoCancel(true).build())
    }
}

@Composable
fun RemoteReminders(store: Notebook) {
    val context = LocalContext.current
    val owner = store.activeOwner ?: return
    var settings by remember(owner) { mutableStateOf<JSONObject?>(null) }
    var expanded by remember(owner) { mutableStateOf(false) }
    var classes by remember(owner) { mutableStateOf(setOf("N01","N08")) }
    var primary by remember(owner) { mutableStateOf(true) }
    var start by remember(owner) { mutableStateOf("21") }
    var end by remember(owner) { mutableStateOf("8") }
    fun refresh(data: JSONObject) {
        settings=data
        data.optJSONObject("device")?.let { device ->
            classes = device.getJSONArray("classes").let { arr -> List(arr.length()){arr.getString(it)}.toSet() }
            primary=device.getBoolean("primary");start=device.getInt("quietStart").toString();end=device.getInt("quietEnd").toString()
        }
    }
    fun enable() {
        store.perform {
            val sdk=FirebaseMessaging.getInstance()
            val token=withContext(Dispatchers.IO){Tasks.await(sdk.token,20,TimeUnit.SECONDS)}
            val cmd=JSONObject().put("channel","fcm").put("target",JSONObject().put("token",token))
                .put("classes",JSONArray(classes.toList())).put("zone",ZoneId.systemDefault().id)
                .put("quietStart",start.toInt()).put("quietEnd",end.toInt()).put("primary",primary)
            refresh(store.write("reminders",cmd))
            sdk.isAutoInitEnabled=true
            store.message="Remote reminder settings saved."
        }
    }
    val permission=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if(granted)enable() else store.message="Notifications are disabled in Android settings."
    }
    OutlinedButton(onClick={expanded=!expanded}){Text("Remote reminder settings")}
    if(!expanded)return
    LaunchedEffect(owner){try{refresh(JSONObject(store.api.request("reminders",token=store.token)))}catch(e:Exception){store.message=e.message.orEmpty()}}
    val data=settings ?: return
    if(!data.getJSONObject("providers").optBoolean("fcm") || FirebaseApp.getApps(context).isEmpty()){
        Text("Remote reminders are unavailable in this build. Your inbox is active.")
        return
    }
    val labels=listOf("Training sessions","Invitations","Interrupted uploads","Alignment checks","Prepared sets","Assignments","Coach replies","Field practice","Interval completion","Match follow-up","Expiring downloads","Exports","Account changes")
    for((index,label) in labels.withIndex()){
        val key="N"+(index+1).toString().padStart(2,'0')
        FilterChip(selected=key in classes,onClick={classes=if(key in classes)classes-key else classes+key},label={Text(label)})
    }
    OutlinedTextField(start,{start=it},label={Text("Quiet hours start (0–23)")})
    OutlinedTextField(end,{end=it},label={Text("Quiet hours end (0–23)")})
    FilterChip(selected=primary,onClick={primary=!primary},label={Text("Primary reminder device")})
    Button(enabled=!store.busy && start.toIntOrNull() in 0..23 && end.toIntOrNull() in 0..23,onClick={
        if(Build.VERSION.SDK_INT>=33)permission.launch(Manifest.permission.POST_NOTIFICATIONS) else enable()
    }){Text("Enable selected reminders")}
    if(data.optJSONObject("device")!=null)TextButton(onClick={store.perform {
        refresh(store.write("reminders",JSONObject().put("action","disable")))
        FirebaseMessaging.getInstance().isAutoInitEnabled=false
        withContext(Dispatchers.IO){ Tasks.await(FirebaseMessaging.getInstance().deleteToken(),20,TimeUnit.SECONDS) }
    }}){Text("Disable remote reminders")}
}
