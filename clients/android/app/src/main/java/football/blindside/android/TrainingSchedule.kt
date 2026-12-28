package football.blindside.android

import android.Manifest
import android.app.*
import android.content.*
import android.os.Build
import android.os.SystemClock
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.delay
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId
import java.util.UUID

class IntervalReminder: BroadcastReceiver(){
    override fun onReceive(context:Context,intent:Intent){
        val account=intent.getStringExtra("account")?:return
        val grant=DeviceVault(context).load()?:return
        if(grant.optString("accountId")!=account || context.getSharedPreferences("alerts",Context.MODE_PRIVATE).getInt(account,-1)!=intent.getIntExtra("revision",-2))return
        val manager=context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("practice","Training reminders",NotificationManager.IMPORTANCE_DEFAULT))
        val open=PendingIntent.getActivity(context,0,Intent(context,MainActivity::class.java),PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        if(manager.areNotificationsEnabled())manager.notify(101,Notification.Builder(context,"practice").setContentTitle("Blindside").setContentText("Your training interval is complete.")
            .setContentIntent(open).setAutoCancel(true).setSmallIcon(android.R.drawable.ic_dialog_info).build())
    }
}

@Composable
fun NativeSchedule(store:Notebook){
    val context=LocalContext.current
    val owner=store.activeOwner?:return
    var home by remember{mutableStateOf<JSONObject?>(null)}
    var revision by remember{mutableIntStateOf(0)}
    var interval by rememberSaveable{mutableStateOf("60")}
    var title by rememberSaveable{mutableStateOf("")};var local by rememberSaveable{mutableStateOf("")}
    var alerts by rememberSaveable{mutableStateOf(false)}
    var remaining by remember{mutableLongStateOf(0L)}
    val permission=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()){allowed->alerts=allowed}
    fun toggle(enable:Boolean){if(enable && Build.VERSION.SDK_INT>=33)permission.launch(Manifest.permission.POST_NOTIFICATIONS)else alerts=enable}
    LaunchedEffect(owner,revision){while(true){
        try{home=JSONObject(store.api.request("schedule",token=store.token))}catch(e:Exception){store.message=e.message.orEmpty()}
        delay(10000)
    }}
    val timer=home?.optJSONObject("timer")
    val state=timer?.optString("state")?:"idle"
    val mine=timer?.optString("deviceId")==store.activeDevice
    LaunchedEffect(timer,alerts){
        if(timer==null)return@LaunchedEffect
        val ms=if(state=="running")Instant.parse(timer.getString("endsAt")).toEpochMilli()-timer.getLong("now")else timer.optLong("remainingMs")
        val end=SystemClock.elapsedRealtime()+ms.coerceAtLeast(0)
        val intent=Intent(context,IntervalReminder::class.java).putExtra("account",owner).putExtra("revision",timer.getInt("revision"))
        val pending=PendingIntent.getBroadcast(context,owner.hashCode(),intent,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val alarm=context.getSystemService(AlarmManager::class.java)
        context.getSharedPreferences("alerts",Context.MODE_PRIVATE).edit().putInt(owner,if(alerts && mine)timer.getInt("revision")else -1).apply()
        alarm.cancel(pending)
        if(alerts && mine && state=="running")alarm.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,end,pending)
        do{remaining=(if(state=="running")end-SystemClock.elapsedRealtime() else ms).coerceAtLeast(0);delay(250)}while(state=="running" && remaining>0L)
    }
    fun act(action:String){store.perform{
        store.write("timer",JSONObject().put("id",UUID.randomUUID().toString()).put("action",action).put("revision",timer?.getInt("revision")?:0)
            .put("seconds",interval.toIntOrNull()?:60).put("confirm",action=="takeover"));revision++
    }}
    RemoteReminders(store)
    Text("Training calendar",style=MaterialTheme.typography.headlineSmall)
    home?.optJSONArray("sessions")?.objects()?.forEach{Text(it.getString("label")+" · "+it.getString("local")+" "+it.getString("zone"))}
    OutlinedTextField(title,{title=it},label={Text("Session name")})
    OutlinedTextField(local,{local=it},label={Text("Venue time (YYYY-MM-DDTHH:mm)")})
    Button(enabled=!store.busy && title.isNotBlank(),onClick={store.perform{
        store.write("schedule",JSONObject().put("action","save").put("series",UUID.randomUUID().toString()).put("from",0).put("revision",0)
            .put("label",title).put("local",local).put("zone",ZoneId.systemDefault().id).put("weeks",1).put("fold","earlier"));title="";revision++
    }}){Text("Save training time")}
    Text("Interval "+((remaining+999)/1000)+" s · "+state)
    FilterChip(selected=alerts,onClick={toggle(!alerts)},label={Text("Local completion reminder")})
    if(state=="running" || state=="paused"){
        if(mine){for(a in listOf(if(state=="running")"pause" else "resume","extend","finish"))TextButton(onClick={act(a)},enabled=!store.busy){Text(a)}}
        else Button(onClick={act("takeover")},enabled=!store.busy){Text("Take over interval")}
    }else{
        OutlinedTextField(interval,{interval=it},label={Text("Interval seconds")});Button(onClick={act("start")},enabled=!store.busy){Text("Start interval")}
    }
    Text("Inbox",style=MaterialTheme.typography.headlineSmall)
    home?.optJSONArray("events")?.objects()?.forEach{event->
        Text(event.getString("label"))
        for(a in listOf("read","snooze"))TextButton(enabled=!store.busy,onClick={store.perform{
            store.write("inbox",JSONObject().put("key",event.getString("key")).put("action",a));revision++
        }}){Text(if(a=="read")"Mark read" else "Snooze")}
    }
}
